//! Bounded single-file inspection pipeline used by the future native broker.
//!
//! This intentionally does not expose a Tauri command. Callers must first
//! establish live runtime authorization and resolve an exact project-scoped
//! root registration. The returned text is filtered before it can cross the
//! native/runtime boundary.

use crate::repository_inspection_policy::{
    decode_text, is_excluded_path, redact_secrets, MAX_INSPECTED_TEXT_BYTES,
};
use crate::repository_reader::read_repository_file;
use crate::repository_inventory::inventory_repository_files;
use crate::repository_roots::ResolvedRepositoryRoot;

pub(crate) const MAX_RESPONSE_TEXT_BYTES: usize = 256 * 1024;

pub(crate) const MAX_INVENTORY_DEPTH: usize = 8;
pub(crate) const MAX_INVENTORY_ENTRIES: usize = 5000;

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct InspectedRepositoryInventory {
    pub relative_paths: Vec<String>,
    pub truncated: bool,
}

pub(crate) fn inventory_repository(
    root: &ResolvedRepositoryRoot,
    max_depth: usize,
    max_entries: usize,
) -> Result<InspectedRepositoryInventory, String> {
    if !(1..=MAX_INVENTORY_DEPTH).contains(&max_depth)
        || !(1..=MAX_INVENTORY_ENTRIES).contains(&max_entries)
    {
        return Err("The requested repository inventory limits are unsupported.".into());
    }
    let (relative_paths, truncated) = inventory_repository_files(
        &root.path,
        root.device,
        root.inode,
        max_depth,
        max_entries,
        is_excluded_path,
    )?;
    Ok(InspectedRepositoryInventory { relative_paths, truncated })
}


#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct InspectedRepositoryFile {
    pub relative_path: String,
    pub text: String,
    pub source_bytes: usize,
    pub redacted: bool,
}

pub(crate) fn inspect_repository_file(
    root: &ResolvedRepositoryRoot,
    relative_path: &str,
    max_bytes: usize,
) -> Result<InspectedRepositoryFile, String> {
    if is_excluded_path(relative_path) {
        return Err("This repository path is excluded from agent inspection.".into());
    }
    if max_bytes == 0 || max_bytes > MAX_INSPECTED_TEXT_BYTES {
        return Err("The requested repository inspection limit is unsupported.".into());
    }

    let bytes = read_repository_file(
        &root.path,
        relative_path,
        root.device,
        root.inode,
        max_bytes,
    )?;
    let decoded = decode_text(&bytes)?;
    let redacted_text = redact_secrets(&decoded);
    if redacted_text.len() > MAX_RESPONSE_TEXT_BYTES {
        return Err("The filtered repository response exceeds the output limit.".into());
    }
    let redacted = redacted_text != decoded;
    Ok(InspectedRepositoryFile {
        relative_path: relative_path.to_string(),
        text: redacted_text,
        source_bytes: bytes.len(),
        redacted,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{fs, path::PathBuf};
    use uuid::Uuid;

    fn root() -> (PathBuf, ResolvedRepositoryRoot) {
        use std::os::unix::fs::MetadataExt;
        let path = std::env::temp_dir().join(format!("sidon-inspection-{}", Uuid::new_v4()));
        fs::create_dir_all(&path).unwrap();
        let metadata = fs::metadata(&path).unwrap();
        let resolved = ResolvedRepositoryRoot {
            path: path.clone(),
            device: metadata.dev(),
            inode: metadata.ino(),
        };
        (path, resolved)
    }

    #[test]
    fn returns_a_bounded_inventory_without_sensitive_paths() {
        let (path, root) = root();
        fs::create_dir_all(path.join("src/nested")).unwrap();
        fs::create_dir_all(path.join(".git/objects")).unwrap();
        fs::write(path.join("README.md"), "readme").unwrap();
        fs::write(path.join("src/main.rs"), "main").unwrap();
        fs::write(path.join("src/nested/lib.rs"), "lib").unwrap();
        fs::write(path.join(".git/objects/object"), "excluded").unwrap();
        let inventory = inventory_repository(&root, 4, 100).unwrap();
        assert_eq!(inventory.relative_paths, vec!["README.md", "src/main.rs", "src/nested/lib.rs"]);
        assert!(!inventory.truncated);
        let _ = fs::remove_dir_all(path);
    }

    #[test]
    fn inventory_reports_depth_truncation_and_rejects_invalid_limits() {
        let (path, root) = root();
        fs::create_dir_all(path.join("a/b/c")).unwrap();
        fs::write(path.join("a/b/c/file.txt"), "deep").unwrap();
        let inventory = inventory_repository(&root, 2, 100).unwrap();
        assert!(inventory.truncated);
        assert!(inventory_repository(&root, 0, 100).is_err());
        assert!(inventory_repository(&root, 9, 100).is_err());
        assert!(inventory_repository(&root, 2, 5001).is_err());
        let _ = fs::remove_dir_all(path);
    }

    #[test]
    fn filters_and_redacts_before_returning_repository_text() {
        let (path, root) = root();
        fs::write(path.join("config.ts"), "const api_key = 'secret-value';\nexport const safe = true;\n").unwrap();
        let inspected = inspect_repository_file(&root, "config.ts", 4096).unwrap();
        assert!(inspected.redacted);
        assert!(!inspected.text.contains("secret-value"));
        assert!(inspected.text.contains("export const safe = true;"));
        assert_eq!(inspected.source_bytes, fs::read(path.join("config.ts")).unwrap().len());
        let _ = fs::remove_dir_all(path);
    }

    #[test]
    fn refuses_excluded_paths_before_opening_them() {
        let (path, root) = root();
        fs::write(path.join(".env"), "TOKEN=should-not-be-read").unwrap();
        assert!(inspect_repository_file(&root, ".env", 4096).is_err());
        let _ = fs::remove_dir_all(path);
    }

    #[test]
    fn enforces_per_file_limits_and_binary_rejection() {
        let (path, root) = root();
        fs::write(path.join("large.txt"), "0123456789").unwrap();
        fs::write(path.join("binary.bin"), b"abc\0def").unwrap();
        assert!(inspect_repository_file(&root, "large.txt", 4).is_err());
        assert!(inspect_repository_file(&root, "binary.bin", 32).is_err());
        assert!(inspect_repository_file(&root, "large.txt", MAX_INSPECTED_TEXT_BYTES + 1).is_err());
        let _ = fs::remove_dir_all(path);
    }
}
