//! Bounded, read-only repository file access for the native host.
//!
//! This module deliberately has no Tauri command and no renderer binding.
//! It accepts only a native-resolved root directory and a relative path.
//! Every path component is opened descriptor-relative with O_NOFOLLOW; it
//! never follows symlinks and never enumerates directories.

#[cfg(unix)]
mod unix {
    use std::{
        ffi::CString,
        fs::File,
        io::Read,
        os::fd::{AsRawFd, FromRawFd},
        os::unix::ffi::OsStrExt,
        path::{Component, Path},
    };

    const MAX_RELATIVE_PATH_BYTES: usize = 4096;
    const MAX_COMPONENTS: usize = 32;
    const MAX_FILE_BYTES: usize = 1024 * 1024;

    fn invalid_path() -> String {
        "Repository reads require a safe relative file path.".to_string()
    }

    fn open_directory(path: &Path) -> Result<File, String> {
        let name = CString::new(path.as_os_str().as_bytes()).map_err(|_| invalid_path())?;
        let fd = unsafe {
            libc::open(
                name.as_ptr(),
                libc::O_RDONLY | libc::O_DIRECTORY | libc::O_CLOEXEC | libc::O_NOFOLLOW,
            )
        };
        if fd < 0 {
            return Err("The registered repository folder could not be opened safely.".to_string());
        }
        Ok(unsafe { File::from_raw_fd(fd) })
    }

    /// Read one regular file under root without following symlinks.
    /// The root itself must already have been resolved by the private registry.
    pub(super) fn read_file(root: &Path, relative_path: &str, expected_device: u64, expected_inode: u64, max_bytes: usize) -> Result<Vec<u8>, String> {
        if relative_path.is_empty()
            || relative_path.len() > MAX_RELATIVE_PATH_BYTES
            || relative_path.as_bytes().contains(&0)
            || max_bytes == 0
            || max_bytes > MAX_FILE_BYTES
        {
            return Err(invalid_path());
        }

        let mut components = Vec::new();
        for component in Path::new(relative_path).components() {
            match component {
                Component::Normal(value) => components.push(value),
                _ => return Err(invalid_path()),
            }
        }
        if components.is_empty() || components.len() > MAX_COMPONENTS {
            return Err(invalid_path());
        }

        let root_handle = open_directory(root)?;
        let mut root_metadata: libc::stat = unsafe { std::mem::zeroed() };
        if unsafe { libc::fstat(root_handle.as_raw_fd(), &mut root_metadata) } != 0
            || root_metadata.st_dev as u64 != expected_device
            || root_metadata.st_ino as u64 != expected_inode
        {
            return Err("The registered repository folder changed before it could be opened.".to_string());
        }
        let mut current = root_handle;
        for component in &components[..components.len() - 1] {
            let name = CString::new(component.as_bytes()).map_err(|_| invalid_path())?;
            let fd = unsafe {
                libc::openat(
                    current.as_raw_fd(),
                    name.as_ptr(),
                    libc::O_RDONLY | libc::O_DIRECTORY | libc::O_CLOEXEC | libc::O_NOFOLLOW,
                )
            };
            if fd < 0 {
                return Err("A repository directory component is unavailable or unsafe.".to_string());
            }
            current = unsafe { File::from_raw_fd(fd) };
        }

        let final_name = CString::new(components[components.len() - 1].as_bytes())
            .map_err(|_| invalid_path())?;
        let fd = unsafe {
            libc::openat(
                current.as_raw_fd(),
                final_name.as_ptr(),
                libc::O_RDONLY | libc::O_CLOEXEC | libc::O_NOFOLLOW | libc::O_NONBLOCK,
            )
        };
        if fd < 0 {
            return Err("The requested repository file is unavailable or unsafe.".to_string());
        }
        let mut file = unsafe { File::from_raw_fd(fd) };
        let mut metadata: libc::stat = unsafe { std::mem::zeroed() };
        if unsafe { libc::fstat(file.as_raw_fd(), &mut metadata) } != 0
            || (metadata.st_mode & libc::S_IFMT) != libc::S_IFREG
        {
            return Err("Repository inspection can read regular files only.".to_string());
        }
        if metadata.st_size < 0 || metadata.st_size as u64 > max_bytes as u64 {
            return Err("The repository file exceeds the configured read limit.".to_string());
        }

        let mut bytes = Vec::with_capacity((metadata.st_size as usize).min(max_bytes));
        file.take(max_bytes as u64 + 1)
            .read_to_end(&mut bytes)
            .map_err(|_| "The repository file could not be read.".to_string())?;
        if bytes.len() > max_bytes {
            return Err("The repository file exceeds the configured read limit.".to_string());
        }
        Ok(bytes)
    }
}

#[cfg(unix)]
pub(crate) fn read_repository_file(
    root: &std::path::Path,
    relative_path: &str,
    expected_device: u64,
    expected_inode: u64,
    max_bytes: usize,
) -> Result<Vec<u8>, String> {
    unix::read_file(root, relative_path, expected_device, expected_inode, max_bytes)
}

#[cfg(not(unix))]
pub(crate) fn read_repository_file(
    _root: &std::path::Path,
    _relative_path: &str,
    _expected_device: u64,
    _expected_inode: u64,
    _max_bytes: usize,
) -> Result<Vec<u8>, String> {
    Err("Safe repository file reads are currently supported on Linux and other Unix platforms only.".to_string())
}

#[cfg(all(test, unix))]
mod tests {
    use super::read_repository_file;
    use std::{fs, os::unix::fs::symlink, path::PathBuf};

    fn temp_dir() -> PathBuf {
        let path = std::env::temp_dir().join(format!("sidon-repository-reader-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&path).unwrap();
        path
    }

    fn root_identity(path: &std::path::Path) -> (u64, u64) {
        use std::os::unix::fs::MetadataExt;
        let metadata = fs::metadata(path).unwrap();
        (metadata.dev(), metadata.ino())
    }

    #[test]
    fn reads_regular_file_within_root() {
        let root = temp_dir();
        fs::create_dir_all(root.join("src")).unwrap();
        fs::write(root.join("src/main.ts"), "export const safe = true;").unwrap();
        let (device, inode) = root_identity(&root);
        assert_eq!(
            read_repository_file(&root, "src/main.ts", device, inode, 128).unwrap(),
            b"export const safe = true;"
        );
        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn rejects_a_root_with_a_stale_directory_identity() {
        let root = temp_dir();
        fs::write(root.join("main.rs"), "safe").unwrap();
        let (device, inode) = root_identity(&root);
        let result = read_repository_file(&root, "main.rs", device, inode.wrapping_add(1), 128);
        assert!(result.is_err());
        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn rejects_absolute_traversal_and_empty_paths() {
        let root = temp_dir();
        assert!(read_repository_file(&root, "/etc/passwd", 0, 0, 128).is_err());
        assert!(read_repository_file(&root, "../outside", 0, 0, 128).is_err());
        assert!(read_repository_file(&root, "src/../../outside", 0, 0, 128).is_err());
        assert!(read_repository_file(&root, "", 0, 0, 128).is_err());
        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn rejects_symlinks_in_intermediate_and_final_components() {
        let root = temp_dir();
        let outside = temp_dir();
        fs::write(outside.join("secret.txt"), "not for SIDON").unwrap();
        symlink(&outside, root.join("linked-dir")).unwrap();
        symlink(outside.join("secret.txt"), root.join("linked-file.txt")).unwrap();
        assert!(read_repository_file(&root, "linked-dir/secret.txt", root_identity(&root).0, root_identity(&root).1, 128).is_err());
        assert!(read_repository_file(&root, "linked-file.txt", root_identity(&root).0, root_identity(&root).1, 128).is_err());
        let _ = fs::remove_dir_all(root);
        let _ = fs::remove_dir_all(outside);
    }

    #[test]
    fn rejects_directories_and_oversized_files() {
        let root = temp_dir();
        fs::create_dir(root.join("nested")).unwrap();
        fs::write(root.join("large.txt"), "0123456789").unwrap();
        assert!(read_repository_file(&root, "nested", root_identity(&root).0, root_identity(&root).1, 128).is_err());
        assert!(read_repository_file(&root, "large.txt", root_identity(&root).0, root_identity(&root).1, 5).is_err());
        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn rejects_fifo_without_blocking() {
        let root = temp_dir();
        let path = root.join("pipe");
        use std::os::unix::ffi::OsStrExt;
        let name = std::ffi::CString::new(path.as_os_str().as_bytes()).unwrap();
        assert_eq!(unsafe { libc::mkfifo(name.as_ptr(), 0o600) }, 0);
        assert!(read_repository_file(&root, "pipe", root_identity(&root).0, root_identity(&root).1, 128).is_err());
        let _ = fs::remove_dir_all(root);
    }
}
