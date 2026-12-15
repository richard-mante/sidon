//! Descriptor-relative, bounded repository inventory.
//!
//! Directory enumeration is native-only. It never follows symlinks, returns
//! regular-file relative paths only, prunes excluded paths before descent,
//! and fails rather than silently returning a partial result at the entry cap.

#[cfg(unix)]
mod unix {
    use std::{
        ffi::{CStr, CString},
        os::fd::{AsRawFd, FromRawFd},
        os::unix::ffi::OsStrExt,
        path::Path,
    };

    use std::fs::File;

    struct OwnedDir(*mut libc::DIR);

    impl Drop for OwnedDir {
        fn drop(&mut self) {
            if !self.0.is_null() {
                unsafe { libc::closedir(self.0); }
            }
        }
    }

    fn open_root(path: &Path, expected_device: u64, expected_inode: u64) -> Result<OwnedDir, String> {
        let name = CString::new(path.as_os_str().as_bytes())
            .map_err(|_| "The registered repository folder path is invalid.".to_string())?;
        let fd = unsafe {
            libc::open(
                name.as_ptr(),
                libc::O_RDONLY | libc::O_DIRECTORY | libc::O_CLOEXEC | libc::O_NOFOLLOW,
            )
        };
        if fd < 0 {
            return Err("The registered repository folder could not be opened safely.".into());
        }
        let file = unsafe { File::from_raw_fd(fd) };
        let mut metadata: libc::stat = unsafe { std::mem::zeroed() };
        if unsafe { libc::fstat(file.as_raw_fd(), &mut metadata) } != 0
            || metadata.st_dev as u64 != expected_device
            || metadata.st_ino as u64 != expected_inode
        {
            return Err("The registered repository folder changed before inventory.".into());
        }
        let duplicate = unsafe { libc::dup(file.as_raw_fd()) };
        if duplicate < 0 {
            return Err("The repository directory could not be enumerated.".into());
        }
        let directory = unsafe { libc::fdopendir(duplicate) };
        if directory.is_null() {
            unsafe { libc::close(duplicate); }
            return Err("The repository directory could not be enumerated.".into());
        }
        Ok(OwnedDir(directory))
    }

    fn walk(
        directory: &OwnedDir,
        prefix: &str,
        depth: usize,
        max_depth: usize,
        max_entries: usize,
        excluded: fn(&str) -> bool,
        files: &mut Vec<String>,
        truncated: &mut bool,
        visited_entries: &mut usize,
    ) -> Result<(), String> {
        loop {
            let entry = unsafe { libc::readdir(directory.0) };
            if entry.is_null() {
                break;
            }
            let name_c = unsafe { CStr::from_ptr((*entry).d_name.as_ptr()) };
            let name_bytes = name_c.to_bytes();
            if name_bytes.is_empty() || name_bytes == b"." || name_bytes == b".." {
                continue;
            }
            let name = match std::str::from_utf8(name_bytes) {
                Ok(value) => value,
                Err(_) => continue,
            };
            if name.contains('/') || name.contains('\\') || name.chars().any(char::is_control) {
                continue;
            }
            *visited_entries += 1;
            if *visited_entries > 20_000 {
                return Err("The repository directory tree exceeds the configured traversal limit.".into());
            }
            let relative = if prefix.is_empty() {
                name.to_string()
            } else {
                format!("{prefix}/{name}")
            };
            if relative.len() > 4096 || excluded(&relative) {
                continue;
            }
            let c_name = CString::new(name_bytes)
                .map_err(|_| "A repository entry has an invalid name.".to_string())?;
            let parent_fd = unsafe { libc::dirfd(directory.0) };
            let mut metadata: libc::stat = unsafe { std::mem::zeroed() };
            if unsafe {
                libc::fstatat(parent_fd, c_name.as_ptr(), &mut metadata, libc::AT_SYMLINK_NOFOLLOW)
            } != 0 {
                continue;
            }
            let kind = metadata.st_mode & libc::S_IFMT;
            if kind == libc::S_IFDIR {
                if depth >= max_depth {
                    *truncated = true;
                    continue;
                }
                let child_fd = unsafe {
                    libc::openat(
                        parent_fd,
                        c_name.as_ptr(),
                        libc::O_RDONLY | libc::O_DIRECTORY | libc::O_CLOEXEC | libc::O_NOFOLLOW,
                    )
                };
                if child_fd < 0 {
                    continue;
                }
                let child_dir = unsafe { libc::fdopendir(child_fd) };
                if child_dir.is_null() {
                    unsafe { libc::close(child_fd); }
                    continue;
                }
                let child = OwnedDir(child_dir);
                walk(&child, &relative, depth + 1, max_depth, max_entries, excluded, files, truncated, visited_entries)?;
            } else if kind == libc::S_IFREG {
                if files.len() >= max_entries {
                    return Err("The repository contains more files than the configured inventory limit.".into());
                }
                files.push(relative);
            }
        }
        Ok(())
    }

    pub(super) fn inventory(
        root: &Path,
        expected_device: u64,
        expected_inode: u64,
        max_depth: usize,
        max_entries: usize,
        excluded: fn(&str) -> bool,
    ) -> Result<(Vec<String>, bool), String> {
        if !(1..=8).contains(&max_depth) || !(1..=5000).contains(&max_entries) {
            return Err("The requested repository inventory limits are unsupported.".into());
        }
        let root_dir = open_root(root, expected_device, expected_inode)?;
        let mut files = Vec::new();
        let mut truncated = false;
        let mut visited_entries = 0;
        walk(&root_dir, "", 1, max_depth, max_entries, excluded, &mut files, &mut truncated, &mut visited_entries)?;
        files.sort_unstable();
        Ok((files, truncated))
    }
}

#[cfg(unix)]
pub(crate) fn inventory_repository_files(
    root: &std::path::Path,
    expected_device: u64,
    expected_inode: u64,
    max_depth: usize,
    max_entries: usize,
    excluded: fn(&str) -> bool,
) -> Result<(Vec<String>, bool), String> {
    unix::inventory(root, expected_device, expected_inode, max_depth, max_entries, excluded)
}

#[cfg(not(unix))]
pub(crate) fn inventory_repository_files(
    _root: &std::path::Path,
    _expected_device: u64,
    _expected_inode: u64,
    _max_depth: usize,
    _max_entries: usize,
    _excluded: fn(&str) -> bool,
) -> Result<(Vec<String>, bool), String> {
    Err("Safe repository inventory is currently supported on Linux and other Unix platforms only.".into())
}

#[cfg(all(test, unix))]
mod tests {
    use super::inventory_repository_files;
    use std::{fs, os::unix::fs::symlink, path::PathBuf};

    fn temp_dir() -> PathBuf {
        let path = std::env::temp_dir().join(format!("sidon-repository-inventory-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&path).unwrap();
        path
    }

    fn identity(path: &std::path::Path) -> (u64, u64) {
        use std::os::unix::fs::MetadataExt;
        let metadata = fs::metadata(path).unwrap();
        (metadata.dev(), metadata.ino())
    }

    fn exclude(path: &str) -> bool {
        crate::repository_inspection_policy::is_excluded_path(path)
    }

    #[test]
    fn inventories_regular_files_and_prunes_sensitive_directories() {
        let root = temp_dir();
        fs::create_dir_all(root.join("src/nested")).unwrap();
        fs::create_dir_all(root.join(".git/objects")).unwrap();
        fs::write(root.join("README.md"), "readme").unwrap();
        fs::write(root.join("src/main.rs"), "main").unwrap();
        fs::write(root.join("src/nested/lib.rs"), "lib").unwrap();
        fs::write(root.join(".git/objects/object"), "private vcs data").unwrap();
        let (device, inode) = identity(&root);
        let (files, truncated) = inventory_repository_files(&root, device, inode, 4, 100, exclude).unwrap();
        assert_eq!(files, vec!["README.md", "src/main.rs", "src/nested/lib.rs"]);
        assert!(!truncated);
        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn does_not_follow_symlinked_directories_or_include_symlinked_files() {
        let root = temp_dir();
        let outside = temp_dir();
        fs::write(outside.join("secret.txt"), "outside").unwrap();
        symlink(&outside, root.join("linked-dir")).unwrap();
        symlink(outside.join("secret.txt"), root.join("linked-file")).unwrap();
        fs::write(root.join("safe.txt"), "safe").unwrap();
        let (device, inode) = identity(&root);
        let (files, _) = inventory_repository_files(&root, device, inode, 4, 100, exclude).unwrap();
        assert_eq!(files, vec!["safe.txt"]);
        let _ = fs::remove_dir_all(root);
        let _ = fs::remove_dir_all(outside);
    }

    #[test]
    fn reports_depth_truncation_and_rejects_stale_root_identity() {
        let root = temp_dir();
        fs::create_dir_all(root.join("a/b/c")).unwrap();
        fs::write(root.join("a/b/c/file.txt"), "deep").unwrap();
        let (device, inode) = identity(&root);
        let (_, truncated) = inventory_repository_files(&root, device, inode, 2, 100, exclude).unwrap();
        assert!(truncated);
        assert!(inventory_repository_files(&root, device, inode, 2, 100, exclude).is_ok());
        assert!(inventory_repository_files(&root, device, inode.wrapping_add(1), 2, 100, exclude).is_err());
        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn fails_instead_of_silently_returning_more_than_the_entry_limit() {
        let root = temp_dir();
        for index in 0..3 {
            fs::write(root.join(format!("{index}.txt")), "x").unwrap();
        }
        let (device, inode) = identity(&root);
        assert!(inventory_repository_files(&root, device, inode, 2, 2, exclude).is_err());
        let _ = fs::remove_dir_all(root);
    }
}
