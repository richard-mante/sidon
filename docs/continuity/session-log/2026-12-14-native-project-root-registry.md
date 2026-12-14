# Native project-root registry foundation

**Date:** 2026-12-14  
**Branch:** `implementation/agent-run-leases`  
**Status:** Native-private persistence foundation implemented; picker and broker remain outstanding.

## Implemented

Added `native/tauri/src-tauri/src/repository_roots.rs` and included it in the native Tauri crate.

The registry currently provides internal Rust APIs to:
- Register a directory supplied by trusted native code, canonicalize it, require a directory, and bind it to exact organization/venture/project identifiers.
- Generate an opaque UUID root ID and version 1 registration.
- Return safe summary metadata only; canonical absolute paths remain in the private persisted record.
- List registrations only for the exact organization/venture/project scope.
- Revoke only within the exact scope and increment the registration version once.
- Reject duplicate active registration of the same canonical directory to the same project.
- Serialize access with an in-process mutex and a private OS file lock, preventing lost updates across threads and separate SIDON processes.
- Persist through a bounded JSON registry in the native app-data directory, using a 0700 directory and 0600 registry/lock files on Unix, exclusive temporary creation, file and parent-directory fsync, atomic rename, and no-follow opens for both registry and lock files. Existing registry and lock files with group/other permissions are rejected.
- Reject symlinked registry files, oversized registry data, invalid registry JSON, invalid scope identifiers, non-directory selections and non-Unicode paths rather than storing a lossy path.

Unit tests were added for opaque summary output, project isolation, non-directory rejection, duplicate registration, scoped revocation/versioning, concurrent updates through separate registry instances, and symlink rejection for both registry and lock files.

## Deliberately not exposed yet

- No Tauri command accepts a path from the renderer.
- No folder picker is registered yet.
- No UI or runtime RPC can create/list/revoke roots yet.
- No agent or Node runtime can read registered folders.
- No generic filesystem plugin, shell access or file-read capability has been added.

The internal registration method is intended to be called only after a future Rust-side folder picker and authenticated project-scope check are in place. The native broker must revalidate project/root registration state on every read.

## Verification boundary

The source and tests are committed, but they have not been compiled or executed in this environment. The file-lock implementation currently targets Unix locking semantics; Windows cross-process locking still needs an equivalent implementation before claiming cross-platform concurrency guarantees. No Rust build or test pass is claimed. The dialog plugin dependency and Cargo.lock update remain unresolved until the supported Rust toolchain is pinned and Cargo can resolve the dependency reproducibly.
