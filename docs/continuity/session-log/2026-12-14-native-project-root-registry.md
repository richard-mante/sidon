# Native project-root registry foundation

**Date:** 2026-12-14  
**Branch:** `implementation/agent-run-leases`  
**Status:** Native-private persistence, scoped Linux picker commands, and exact-scope root resolution implemented; authenticated reverse broker and repository reads remain outstanding.

## Implemented

Added `native/tauri/src-tauri/src/repository_roots.rs` and included it in the native Tauri crate.

The registry currently provides internal Rust APIs to:
- Register a directory supplied by trusted native code, canonicalize it, require a directory, and bind it to exact organization/venture/project identifiers.
- Generate an opaque UUID root ID and version 1 registration.
- Return safe summary metadata only; canonical absolute paths remain in the private persisted record.
- List registrations only for the exact organization/venture/project scope.
- Revoke only within the exact scope and increment the registration version once.
- Resolve a canonical root path only inside native Rust when the exact root ID, organization, venture, project and expected version match; reject revoked, stale, missing or no-longer-canonical roots. On Unix, bind the registration to the selected directory's device/inode identity and reject replacement at the same path. Legacy registrations without this identity are rejected by the resolver and must be revoked/re-registered before any future read. The resolver is crate-private and is not exposed to Tauri commands or the renderer.
- Reject duplicate active registration of the same canonical directory to the same project.
- Serialize access with an in-process mutex and a private OS file lock, preventing lost updates across threads and separate SIDON processes.
- Persist through a bounded JSON registry in the native app-data directory, using a 0700 directory and 0600 registry/lock files on Unix, exclusive temporary creation, file and parent-directory fsync, atomic rename, and no-follow opens for both registry and lock files. Existing registry and lock files with group/other permissions are rejected.
- Reject symlinked registry files, oversized registry data, invalid registry JSON, invalid scope identifiers, non-directory selections and non-Unicode paths rather than storing a lossy path.

Unit tests were added for opaque summary output, project isolation, non-directory rejection, duplicate registration, scoped revocation/versioning, exact-scope root resolution, stale-version, revoked-root and directory-replacement rejection, concurrent updates through separate registry instances, and symlink rejection for both registry and lock files.

## Deliberately not exposed yet

- No Tauri command accepts a path from the renderer.
- The renderer can create/list/revoke roots only through the scoped native commands described below.
- No agent or Node runtime can read registered folders; the crate-private root resolver is not a file-read API.
- No generic filesystem plugin, shell access or file-read capability has been added.

The registration method is called only after the Rust-side folder picker and authenticated project-scope check. A future native broker must revalidate project/root registration state on every read and must perform descriptor-relative, bounded file access rather than returning paths to the runtime.

## Verification boundary

The source and tests are committed, but they have not been compiled or executed in this environment. The file-lock implementation currently targets Unix locking semantics; Windows cross-process locking still needs an equivalent implementation before claiming cross-platform concurrency guarantees. No Rust build or test pass is claimed. The dialog plugin dependency and Cargo.lock update remain unresolved until the supported Rust toolchain is pinned and Cargo can resolve the dependency reproducibly.

## Native picker and scoped command integration

- `AppState` now owns the persistent `RepositoryRootRegistry` initialized from the private Tauri app-data directory.
- Added Rust-only Tauri commands:
  - `register_project_repository_root` opens the native Linux folder chooser and registers the selected directory.
  - `list_project_repository_roots` returns only opaque, project-scoped metadata.
  - `revoke_project_repository_root` revokes a registration and advances its version.
- Renderer arguments contain only organization, venture, project and root IDs. No renderer command accepts a filesystem path; absolute paths remain inside native Rust and the private registry.
- Before registration, the native host asks the runtime for `workspace.access.get` and requires `project.manage`. It then verifies the exact project through `projects.list`. Authorization is checked again after the folder picker closes to avoid retaining access after a membership change during user interaction.
- Listing requires `project.read`. Revocation requires `project.manage`. Archived projects cannot gain new roots, but their roots remain listable and revocable.
- Linux folder selection currently uses an installed absolute-path executable (`/usr/bin/zenity` or `/usr/bin/kdialog`, with `/bin` fallbacks) without shell interpolation. Cancellation is represented explicitly. Non-Linux builds return an unsupported-platform error until their native picker is implemented.
- The picker is run through Tauri's blocking task pool so it does not block the UI event loop.
- This change does not read repository contents, expose paths, grant agent access, or add generic filesystem commands. The native authenticated repository-read broker remains a separate prerequisite.
- No Rust toolchain is available in this execution environment; the new Rust commands and tests have not been compiled or run. The Linux desktop chooser also still needs a manual test on the target Zorin installation, including cancellation and missing-picker behavior.
