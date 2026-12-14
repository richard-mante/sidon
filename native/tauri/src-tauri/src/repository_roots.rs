//! Native-private registry for founder-selected project roots.
//!
//! This module exposes no Tauri command and no renderer-facing path value.
//! Scoped Tauri commands use it only after runtime permission and project
//! checks. It returns opaque summaries to the renderer; the crate-private
//! resolver is reserved for the future native read broker. Repository content
//! reads remain disabled until that broker and its bounded protocol exist.

use serde::{Deserialize, Serialize};
use std::{
    fs::{self, File, OpenOptions},
    io::{Read, Write},
    path::{Path, PathBuf},
    sync::Mutex,
};
use uuid::Uuid;

const REGISTRY_FILE: &str = "repository-roots.json";
const REGISTRY_LOCK_FILE: &str = ".repository-roots.lock";
const MAX_REGISTRY_BYTES: u64 = 1024 * 1024;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
struct FilesystemIdentity {
    device: u64,
    inode: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
struct RootRecord {
    id: String,
    organization_id: String,
    venture_id: String,
    project_id: String,
    display_name: String,
    canonical_path: String,
    #[serde(default)]
    filesystem_identity: Option<FilesystemIdentity>,
    version: u64,
    revoked: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub(crate) struct RootSummary {
    pub id: String,
    pub organization_id: String,
    pub venture_id: String,
    pub project_id: String,
    pub display_name: String,
    pub version: u64,
    pub revoked: bool,
}

impl From<&RootRecord> for RootSummary {
    fn from(record: &RootRecord) -> Self {
        Self {
            id: record.id.clone(),
            organization_id: record.organization_id.clone(),
            venture_id: record.venture_id.clone(),
            project_id: record.project_id.clone(),
            display_name: record.display_name.clone(),
            version: record.version,
            revoked: record.revoked,
        }
    }
}

#[derive(Debug, Clone)]
pub(crate) struct ResolvedRepositoryRoot {
    pub path: PathBuf,
    pub device: u64,
    pub inode: u64,
}

pub(crate) struct RepositoryRootRegistry {
    directory: PathBuf,
    file_path: PathBuf,
    lock_path: PathBuf,
    mutation_lock: Mutex<()>,
}

fn filesystem_identity(metadata: &fs::Metadata) -> Option<FilesystemIdentity> {
    #[cfg(unix)]
    {
        use std::os::unix::fs::MetadataExt;
        Some(FilesystemIdentity { device: metadata.dev(), inode: metadata.ino() })
    }
    #[cfg(not(unix))]
    {
        let _ = metadata;
        None
    }
}

impl RepositoryRootRegistry {
    pub(crate) fn new(app_data_dir: &Path) -> Result<Self, String> {
        fs::create_dir_all(app_data_dir)
            .map_err(|_| "SIDON could not initialize private repository storage.".to_string())?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            fs::set_permissions(app_data_dir, fs::Permissions::from_mode(0o700))
                .map_err(|_| "SIDON could not secure private repository storage.".to_string())?;
        }
        Ok(Self {
            directory: app_data_dir.to_path_buf(),
            file_path: app_data_dir.join(REGISTRY_FILE),
            lock_path: app_data_dir.join(REGISTRY_LOCK_FILE),
            mutation_lock: Mutex::new(()),
        })
    }

    /// Register a directory selected by trusted native UI code. Never expose
    /// this method through a renderer command that accepts an arbitrary path.
    pub(crate) fn register_selected_directory(
        &self,
        selected_path: &Path,
        organization_id: &str,
        venture_id: &str,
        project_id: &str,
    ) -> Result<RootSummary, String> {
        let _guard = self.mutation_lock.lock().map_err(|_| "The repository registry is unavailable.".to_string())?;
        let _process_guard = self.acquire_process_lock()?;
        for value in [organization_id, venture_id, project_id] {
            if value.trim().is_empty() || value.len() > 128 {
                return Err("A valid organization, venture and project scope is required.".to_string());
            }
        }

        let canonical = fs::canonicalize(selected_path)
            .map_err(|_| "The selected repository folder is unavailable.".to_string())?;
        let metadata = fs::metadata(&canonical)
            .map_err(|_| "The selected repository folder could not be inspected.".to_string())?;
        if !metadata.is_dir() {
            return Err("The selected repository location must be a directory.".to_string());
        }

        let display_name = canonical
            .file_name()
            .and_then(|name| name.to_str())
            .filter(|name| !name.trim().is_empty())
            .unwrap_or("Repository")
            .chars()
            .take(120)
            .collect::<String>();

        let canonical_string = canonical
            .to_str()
            .ok_or_else(|| "The selected folder path uses an unsupported encoding.".to_string())?
            .to_string();
        let mut records = self.read_records()?;
        if records.iter().any(|record| {
            !record.revoked
                && record.project_id == project_id
                && record.canonical_path == canonical_string
        }) {
            return Err("This folder is already registered to the selected project.".to_string());
        }

        let record = RootRecord {
            id: Uuid::new_v4().to_string(),
            organization_id: organization_id.to_string(),
            venture_id: venture_id.to_string(),
            project_id: project_id.to_string(),
            display_name,
            canonical_path: canonical_string,
            filesystem_identity: filesystem_identity(&metadata),
            version: 1,
            revoked: false,
        };
        let summary = RootSummary::from(&record);
        records.push(record);
        self.write_records(&records)?;
        Ok(summary)
    }

    pub(crate) fn list(&self, organization_id: &str, venture_id: &str, project_id: &str) -> Result<Vec<RootSummary>, String> {
        let _guard = self.mutation_lock.lock().map_err(|_| "The repository registry is unavailable.".to_string())?;
        let _process_guard = self.acquire_process_lock()?;
        Ok(self.read_records()?.iter()
            .filter(|record| record.organization_id == organization_id
                && record.venture_id == venture_id
                && record.project_id == project_id)
            .map(RootSummary::from)
            .collect())
    }

    /// Resolve a registered root only for the exact project scope and version.
    /// This remains crate-private: no renderer or runtime command receives the path.
    pub(crate) fn resolve_active_root(
        &self,
        root_id: &str,
        organization_id: &str,
        venture_id: &str,
        project_id: &str,
        expected_version: u64,
    ) -> Result<ResolvedRepositoryRoot, String> {
        let _guard = self.mutation_lock.lock()
            .map_err(|_| "The repository registry is unavailable.".to_string())?;
        let _process_guard = self.acquire_process_lock()?;
        let records = self.read_records()?;
        let record = records.iter().find(|record| {
            record.id == root_id
                && record.organization_id == organization_id
                && record.venture_id == venture_id
                && record.project_id == project_id
        }).ok_or_else(|| "The repository registration is not available in this project.".to_string())?;
        if record.revoked {
            return Err("The repository registration has been revoked.".to_string());
        }
        if record.version != expected_version {
            return Err("The repository registration has changed; refresh project access before continuing.".to_string());
        }

        let stored_path = PathBuf::from(&record.canonical_path);
        let current_path = fs::canonicalize(&stored_path)
            .map_err(|_| "The registered repository folder is no longer available.".to_string())?;
        if current_path != stored_path {
            return Err("The registered repository folder no longer resolves to its original location.".to_string());
        }
        let metadata = fs::metadata(&current_path)
            .map_err(|_| "The registered repository folder could not be inspected.".to_string())?;
        if !metadata.is_dir() {
            return Err("The registered repository location is no longer a directory.".to_string());
        }
        let expected_identity = record.filesystem_identity.as_ref()
            .ok_or_else(|| "This repository registration predates directory identity checks; revoke it and register the folder again.".to_string())?;
        if filesystem_identity(&metadata).as_ref() != Some(expected_identity) {
            return Err("The registered repository folder was replaced; register the current folder again.".to_string());
        }
        let identity = expected_identity;
        Ok(ResolvedRepositoryRoot {
            path: current_path,
            device: identity.device,
            inode: identity.inode,
        })
    }

    pub(crate) fn revoke(&self, root_id: &str, organization_id: &str, venture_id: &str, project_id: &str) -> Result<RootSummary, String> {
        let _guard = self.mutation_lock.lock().map_err(|_| "The repository registry is unavailable.".to_string())?;
        let _process_guard = self.acquire_process_lock()?;
        let mut records = self.read_records()?;
        let index = records.iter().position(|record| {
            record.id == root_id
                && record.organization_id == organization_id
                && record.venture_id == venture_id
                && record.project_id == project_id
        }).ok_or_else(|| "The repository registration was not found in this project.".to_string())?;

        if !records[index].revoked {
            records[index].revoked = true;
            records[index].version = records[index].version.saturating_add(1);
            self.write_records(&records)?;
        }
        Ok(RootSummary::from(&records[index]))
    }

    /// Serialize access across separate SIDON processes as well as threads.
    /// The lock file contains no sensitive data and is kept inside the private
    /// app-data directory. Its descriptor remains open for the lock lifetime.
    fn acquire_process_lock(&self) -> Result<RegistryProcessLock, String> {
        RegistryProcessLock::acquire(&self.lock_path)
    }

    fn read_records(&self) -> Result<Vec<RootRecord>, String> {
        let metadata = match fs::symlink_metadata(&self.file_path) {
            Ok(metadata) => metadata,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
            Err(_) => return Err("SIDON could not read its private repository registry.".to_string()),
        };
        if !metadata.file_type().is_file() || metadata.len() > MAX_REGISTRY_BYTES {
            return Err("The private repository registry failed its safety check.".to_string());
        }
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            if metadata.permissions().mode() & 0o077 != 0 {
                return Err("The private repository registry is not sufficiently restricted.".to_string());
            }
        }

        let mut options = OpenOptions::new();
        options.read(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            options.custom_flags(libc::O_NOFOLLOW | libc::O_CLOEXEC | libc::O_NONBLOCK);
        }
        let mut file = options.open(&self.file_path)
            .map_err(|_| "SIDON could not open its private repository registry.".to_string())?;
        let opened_metadata = file.metadata()
            .map_err(|_| "SIDON could not inspect its private repository registry.".to_string())?;
        if !opened_metadata.file_type().is_file() {
            return Err("The private repository registry is not a regular file.".to_string());
        }
        let mut contents = String::new();
        file.take(MAX_REGISTRY_BYTES + 1).read_to_string(&mut contents)
            .map_err(|_| "SIDON could not read its private repository registry.".to_string())?;
        if contents.len() as u64 > MAX_REGISTRY_BYTES {
            return Err("The private repository registry exceeds its safety limit.".to_string());
        }
        serde_json::from_str(&contents)
            .map_err(|_| "The private repository registry is invalid.".to_string())
    }

    fn write_records(&self, records: &[RootRecord]) -> Result<(), String> {
        let contents = serde_json::to_vec(records)
            .map_err(|_| "SIDON could not encode its private repository registry.".to_string())?;
        if contents.len() as u64 > MAX_REGISTRY_BYTES {
            return Err("The private repository registry exceeds its safety limit.".to_string());
        }

        let temporary_path = self.directory.join(format!(".repository-roots-{}.tmp", Uuid::new_v4()));
        let result = (|| {
            let mut options = OpenOptions::new();
            options.write(true).create_new(true);
            #[cfg(unix)]
            {
                use std::os::unix::fs::OpenOptionsExt;
                options.mode(0o600).custom_flags(libc::O_NOFOLLOW | libc::O_CLOEXEC);
            }
            let mut file: File = options.open(&temporary_path)
                .map_err(|_| "SIDON could not create a private repository registry update.".to_string())?;
            file.write_all(&contents)
                .and_then(|_| file.sync_all())
                .map_err(|_| "SIDON could not persist the repository registry.".to_string())?;
            fs::rename(&temporary_path, &self.file_path)
                .map_err(|_| "SIDON could not publish the repository registry update.".to_string())?;
            #[cfg(unix)]
            File::open(&self.directory)
                .and_then(|directory| directory.sync_all())
                .map_err(|_| "SIDON could not confirm repository registry durability.".to_string())?;
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                fs::set_permissions(&self.file_path, fs::Permissions::from_mode(0o600))
                    .map_err(|_| "SIDON could not secure the repository registry.".to_string())?;
            }
            Ok(())
        })();
        if result.is_err() {
            let _ = fs::remove_file(&temporary_path);
        }
        result
    }
}

struct RegistryProcessLock {
    file: File,
}

impl RegistryProcessLock {
    fn acquire(path: &Path) -> Result<Self, String> {
        let mut options = OpenOptions::new();
        options.read(true).write(true).create(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            options.mode(0o600).custom_flags(libc::O_NOFOLLOW | libc::O_CLOEXEC | libc::O_NONBLOCK);
        }
        let file = options.open(path)
            .map_err(|_| "SIDON could not secure repository registry coordination.".to_string())?;
        let lock_metadata = file.metadata()
            .map_err(|_| "SIDON could not inspect repository registry coordination.".to_string())?;
        if !lock_metadata.file_type().is_file() {
            return Err("Repository registry coordination failed its safety check.".to_string());
        }
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            if lock_metadata.permissions().mode() & 0o077 != 0 {
                return Err("Repository registry coordination is not private.".to_string());
            }
        }

        #[cfg(unix)]
        {
            use std::os::fd::AsRawFd;
            loop {
                // SAFETY: the descriptor is valid and remains owned by `file`
                // until RegistryProcessLock is dropped.
                let result = unsafe { libc::flock(file.as_raw_fd(), libc::LOCK_EX) };
                if result == 0 {
                    break;
                }
                let error = std::io::Error::last_os_error();
                if error.kind() != std::io::ErrorKind::Interrupted {
                    return Err("SIDON could not lock its repository registry.".to_string());
                }
            }
        }
        Ok(Self { file })
    }
}

impl Drop for RegistryProcessLock {
    fn drop(&mut self) {
        #[cfg(unix)]
        {
            use std::os::fd::AsRawFd;
            // SAFETY: the descriptor remains valid for the duration of drop.
            let _ = unsafe { libc::flock(self.file.as_raw_fd(), libc::LOCK_UN) };
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn test_dir() -> PathBuf {
        let nonce = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos();
        let path = std::env::temp_dir().join(format!("sidon-root-registry-{nonce}"));
        fs::create_dir_all(&path).unwrap();
        path
    }

    #[test]
    fn registration_returns_opaque_project_scoped_metadata_only() {
        let temp = test_dir();
        let app_data = temp.join("app-data");
        let selected = temp.join("source-code");
        fs::create_dir_all(&selected).unwrap();
        fs::write(selected.join("secret.txt"), "must never appear in summary").unwrap();

        let registry = RepositoryRootRegistry::new(&app_data).unwrap();
        let summary = registry.register_selected_directory(&selected, "org-a", "venture-a", "project-a").unwrap();
        let encoded = serde_json::to_string(&summary).unwrap();

        assert!(!encoded.contains(selected.to_string_lossy().as_ref()));
        assert!(!encoded.contains("secret.txt"));
        assert_eq!(summary.version, 1);
        assert_eq!(registry.list("org-a", "venture-a", "project-a").unwrap(), vec![summary]);
        assert!(registry.list("org-b", "venture-a", "project-a").unwrap().is_empty());
        let _ = fs::remove_dir_all(temp);
    }

    #[test]
    fn root_resolution_requires_exact_scope_active_state_and_version() {
        let temp = test_dir();
        let app_data = temp.join("app-data");
        let selected = temp.join("source-code");
        fs::create_dir_all(&selected).unwrap();

        let registry = RepositoryRootRegistry::new(&app_data).unwrap();
        let root = registry.register_selected_directory(&selected, "org", "venture", "project").unwrap();
        assert_eq!(
            registry.resolve_active_root(&root.id, "org", "venture", "project", 1).unwrap().path,
            fs::canonicalize(&selected).unwrap()
        );
        assert!(registry.resolve_active_root(&root.id, "other-org", "venture", "project", 1).is_err());
        assert!(registry.resolve_active_root_path(&root.id, "org", "venture", "project", 2).is_err());
        registry.revoke(&root.id, "org", "venture", "project").unwrap();
        assert!(registry.resolve_active_root_path(&root.id, "org", "venture", "project", 1).is_err());
        let _ = fs::remove_dir_all(temp);
    }

    #[test]
    fn root_resolution_rejects_replaced_directory_identity() {
        #[cfg(unix)]
        {
            let temp = test_dir();
            let app_data = temp.join("app-data");
            let selected = temp.join("source-code");
            let moved = temp.join("source-code-original");
            fs::create_dir_all(&selected).unwrap();

            let registry = RepositoryRootRegistry::new(&app_data).unwrap();
            let root = registry.register_selected_directory(&selected, "org", "venture", "project").unwrap();
            fs::rename(&selected, &moved).unwrap();
            fs::create_dir_all(&selected).unwrap();

            assert!(registry.resolve_active_root_path(&root.id, "org", "venture", "project", 1).is_err());
            let _ = fs::remove_dir_all(temp);
        }
    }

    #[test]
    fn rejects_non_directories_and_duplicate_active_registration() {
        let temp = test_dir();
        let app_data = temp.join("app-data");
        let selected = temp.join("source-code");
        fs::create_dir_all(&selected).unwrap();
        let file = temp.join("file.txt");
        fs::write(&file, "not a directory").unwrap();

        let registry = RepositoryRootRegistry::new(&app_data).unwrap();
        assert!(registry.register_selected_directory(&file, "org", "venture", "project").is_err());
        registry.register_selected_directory(&selected, "org", "venture", "project").unwrap();
        assert!(registry.register_selected_directory(&selected, "org", "venture", "project").is_err());
        let _ = fs::remove_dir_all(temp);
    }

    #[test]
    fn revocation_is_project_scoped_and_increments_version() {
        let temp = test_dir();
        let app_data = temp.join("app-data");
        let selected = temp.join("source-code");
        fs::create_dir_all(&selected).unwrap();

        let registry = RepositoryRootRegistry::new(&app_data).unwrap();
        let root = registry.register_selected_directory(&selected, "org", "venture", "project").unwrap();
        assert!(registry.revoke(&root.id, "other-org", "venture", "project").is_err());
        let revoked = registry.revoke(&root.id, "org", "venture", "project").unwrap();
        assert!(revoked.revoked);
        assert_eq!(revoked.version, 2);
        assert_eq!(registry.revoke(&root.id, "org", "venture", "project").unwrap().version, 2);
        let _ = fs::remove_dir_all(temp);
    }

    #[test]
    fn separate_registry_instances_do_not_lose_concurrent_updates() {
        let temp = test_dir();
        let app_data = temp.join("app-data");
        let first_root = temp.join("first");
        let second_root = temp.join("second");
        fs::create_dir_all(&first_root).unwrap();
        fs::create_dir_all(&second_root).unwrap();

        let first_registry = RepositoryRootRegistry::new(&app_data).unwrap();
        let second_registry = RepositoryRootRegistry::new(&app_data).unwrap();
        let first = std::thread::spawn(move || {
            first_registry.register_selected_directory(&first_root, "org", "venture", "project").unwrap()
        });
        let second = std::thread::spawn(move || {
            second_registry.register_selected_directory(&second_root, "org", "venture", "project").unwrap()
        });
        let first_summary = first.join().unwrap();
        let second_summary = second.join().unwrap();

        let registry = RepositoryRootRegistry::new(&app_data).unwrap();
        let summaries = registry.list("org", "venture", "project").unwrap();
        assert_eq!(summaries.len(), 2);
        assert!(summaries.iter().any(|summary| summary.id == first_summary.id));
        assert!(summaries.iter().any(|summary| summary.id == second_summary.id));
        let _ = fs::remove_dir_all(temp);
    }

    #[test]
    fn rejects_registry_lock_symlinks() {
        #[cfg(unix)]
        {
            use std::os::unix::fs::symlink;
            let temp = test_dir();
            let app_data = temp.join("app-data");
            fs::create_dir_all(&app_data).unwrap();
            let target = temp.join("outside.lock");
            fs::write(&target, "").unwrap();
            symlink(&target, app_data.join(REGISTRY_LOCK_FILE)).unwrap();
            let registry = RepositoryRootRegistry::new(&app_data).unwrap();
            assert!(registry.list("org", "venture", "project").is_err());
            let _ = fs::remove_dir_all(temp);
        }
    }

    #[test]
    fn rejects_registry_symlinks() {
        #[cfg(unix)]
        {
            use std::os::unix::fs::symlink;
            let temp = test_dir();
            let app_data = temp.join("app-data");
            fs::create_dir_all(&app_data).unwrap();
            let target = temp.join("outside.json");
            fs::write(&target, "[]").unwrap();
            symlink(&target, app_data.join(REGISTRY_FILE)).unwrap();
            let registry = RepositoryRootRegistry::new(&app_data).unwrap();
            assert!(registry.list("org", "venture", "project").is_err());
            let _ = fs::remove_dir_all(temp);
        }
    }
}
