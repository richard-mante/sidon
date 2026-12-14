# Repository inspection prerequisites

**Date:** 2026-12-14  
**Status:** Project metadata and project-scope enforcement implemented; native trusted-root registration and repository inspection remain outstanding.

## What the current repository provides

- SIDON has organization, venture and first-class project records. Projects are scoped to a venture, have UUID identities, unique per-venture slugs and append-only creation history.
- Operation creation and agent-assignment creation now reject project IDs that do not resolve to an active project in the exact organization and venture.
- Agent profiles must explicitly include the project ID before receiving a project-scoped assignment.
- Agent run records and authorization checks carry the optional project scope.
- The native Tauri host is in `native/tauri/src-tauri`. It supervises the Node runtime and exposes a narrow command bridge.
- The runtime process currently receives its own socket path, database path and launch capability. Its current working directory is the monorepo root used to launch SIDON, not a user-selected venture repository.

## Missing prerequisites

There is no persisted repository-root mapping, native folder-selection flow, or production filesystem read capability. A valid project ID proves only that the project exists in SIDON; it does not prove that a local directory has been selected or authorize filesystem access.

## Security decision

Do not expose a runtime command that accepts an arbitrary filesystem path from a renderer or agent. Do not register the SIDON monorepo root as a project repository by default.

The native host must obtain an explicit folder selection from the founder and register the canonical directory against a real project record. The runtime and agents should refer to an opaque root registration ID, not an arbitrary path.

### Native folder-picker integration

Tauri v2's official dialog plugin supports folder selection on Linux, Windows and macOS. The JavaScript `open()` API adds selected paths to filesystem and asset-protocol scopes; the official API reference recommends a dedicated command when security is more important than convenience. SIDON should therefore use the plugin's Rust `DialogExt` API behind a dedicated Tauri command, not expose the generic JavaScript picker or filesystem plugin to the renderer. See the [official Tauri dialog documentation](https://v2.tauri.app/plugin/dialog/) and [JavaScript API security note](https://v2.tauri.app/reference/javascript/dialog/).

The current native Cargo lockfile does not contain `tauri-plugin-dialog` or its `rfd` dependency, and the desktop package lock has no dialog package. The repository does not declare a Rust toolchain pin. Before adding the plugin, resolve it with the project's actual Rust toolchain and package manager, update the native Cargo lockfile, and verify the minimum Rust version and Linux portal behavior. Do not hand-edit dependency lockfiles or leave the native dependency unresolved. The picker should remain a Rust-side API, so the desktop frontend does not need the dialog JavaScript package.

## Native/runtime boundary clarification

The detailed design is recorded in [Native project repository access boundary](../../architecture/native-project-repository-access.md). In particular, the current native bridge is one-way (Tauri commands call the Node runtime); it does not provide a runtime-to-native filesystem request channel. The implementation must not work around this by giving the renderer or Node runtime arbitrary absolute-path access.

The selected architecture keeps canonical paths and actual file reads inside the native host. The runtime retains governance and requests narrowly scoped reads through a private, capability-authenticated reverse broker. This broker, its lifecycle, and its adversarial protocol tests are prerequisites—not optional implementation details—for the repository inspector.

## Registration and read invariants

At registration and every read:
- Canonicalize the selected root and requested candidate path.
- Resolve symlinks and reject any target outside the canonical root.
- Reject absolute paths, traversal segments, device files, sockets and other non-regular files.
- Open files without following symlinks where the platform supports it; defend against time-of-check/time-of-use changes.
- Enforce maximum file count, per-file bytes, aggregate bytes and traversal depth.
- Keep the adapter read-only; no shell, writes, process execution or implicit network access.
- Bind the exact root ID, relative paths, traversal limits and adapter version into the authorized payload digest.
- Return structured evidence (relative path, content hash, byte count and safe metadata), with secret-aware redaction before model context is built.
- Revalidate project status, registration status and live agent lease immediately before each read.

## Correct implementation order

1. Project registry and project-scope validation — implemented on the current branch.
2. Resolve the official Tauri dialog dependency and lockfile using the pinned/selected toolchain; implement a dedicated Rust folder-selection command.
3. Persist an opaque project-to-root registration in the local runtime database. Keep absolute paths out of agent-visible project metadata and tool payloads.
4. Add a narrowly scoped runtime read service that resolves only registered root IDs and enforces path containment and resource limits.
5. Register the versioned `repository.read` adapter and test it against temporary roots, traversal, symlink escapes, unregistered roots, size limits, project/venture mismatch and revoked leases.

## Verification boundary

This is a source inspection and architecture decision, not a runtime test. The filesystem adapter and root registration have not been implemented. Tests added for project scope enforcement are authored but have not been executed. PR #179 remains open and unmerged.

## Native root registry progress

The native crate now includes an internal `RepositoryRootRegistry` foundation in `native/tauri/src-tauri/src/repository_roots.rs`. It persists canonical paths privately, returns opaque root IDs and safe summaries, scopes list/revoke operations to organization + venture + project, versions revocation, and uses restrictive Unix permissions and no-follow registry-file opens. Unit tests are authored for scope isolation, path non-disclosure, duplicate registration, revocation and registry symlink rejection.

This is intentionally not exposed to Tauri commands yet. The Rust-only picker, authenticated founder/project binding at the command boundary, native reverse broker, and filesystem reader are still outstanding. Tests remain unexecuted.

