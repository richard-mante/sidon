# Repository inspection prerequisites

**Date:** 2026-12-14  
**Status:** Project metadata, project-scope enforcement, private native root registry, scoped Linux folder-picker commands, and desktop project/repository registration UI implemented; authenticated reverse broker and repository inspection remain outstanding.

## What the current repository provides

- SIDON has organization, venture and first-class project records. Projects are scoped to a venture, have UUID identities, unique per-venture slugs and append-only creation history.
- Operation creation and agent-assignment creation now reject project IDs that do not resolve to an active project in the exact organization and venture.
- Agent profiles must explicitly include the project ID before receiving a project-scoped assignment.
- Agent run records and authorization checks carry the optional project scope.
- The native Tauri host is in `native/tauri/src-tauri`. It supervises the Node runtime and exposes a narrow command bridge.
- The runtime process currently receives its own socket path, database path and launch capability. Its current working directory is the monorepo root used to launch SIDON, not a user-selected venture repository.

## Missing prerequisites

A private native repository-root mapping and Linux folder-selection command now exist. There is still no production filesystem read capability. A valid project ID alone does not prove that a local directory has been selected or authorize filesystem access.

## Security decision

Do not expose a runtime command that accepts an arbitrary filesystem path from a renderer or agent. Do not register the SIDON monorepo root as a project repository by default.

The native host must obtain an explicit folder selection from the founder and register the canonical directory against a real project record. The runtime and agents should refer to an opaque root registration ID, not an arbitrary path.

### Native folder-picker integration

The current implementation uses a dedicated Rust Tauri command and an installed Linux desktop chooser (Zenity or KDialog) invoked by absolute executable path, without shell interpolation. The chooser runs on Tauri's blocking task pool. The selected path is never returned to the renderer; the native host canonicalizes and stores it in the private registry, returning only opaque project-scoped metadata.

Before opening the chooser, the command requires project.manage through the authenticated runtime and verifies the exact active project. It repeats authorization after the chooser closes to prevent access changes during the interaction from being ignored. Listing requires project.read; revocation requires project.manage. Archived projects may still have registrations listed and revoked, but cannot receive new roots.

This is currently Linux-only and depends on Zenity or KDialog being installed. Non-Linux implementations remain outstanding. The Tauri dialog plugin was not added: its dependency and Rust-version requirements could not be resolved and locked with a local Rust toolchain in the implementation environment. Do not expose a generic JavaScript picker or filesystem plugin to the renderer.

## Native/runtime boundary clarification

The detailed design is recorded in [Native project repository access boundary](../../architecture/native-project-repository-access.md). In particular, the current native bridge is one-way (Tauri commands call the Node runtime); it does not provide a runtime-to-native filesystem request channel. The implementation must not work around this by giving the renderer or Node runtime arbitrary absolute-path access.

The selected architecture keeps canonical paths and actual file reads inside the native host. The new root resolver is only a private lookup primitive, not a filesystem read capability. The runtime retains governance and requests narrowly scoped reads through a private, capability-authenticated reverse broker. A bounded Unix native reader primitive is now authored, but it is not exposed through a command or connected to the runtime. The broker, its lifecycle, and its adversarial protocol tests are prerequisites—not optional implementation details—for the repository inspector.

## Registration and read invariants

At registration and every read:
- Canonicalize and identity-bind the selected root at registration. At read time, open that root and verify its device/inode identity.
- Traverse requested relative paths descriptor-relative with no-follow opens; reject symlinks rather than resolving them.
- Reject absolute paths, traversal segments, device files, sockets and other non-regular files.
- Open files without following symlinks where the platform supports it; defend against time-of-check/time-of-use changes.
- Enforce maximum file count, per-file bytes, aggregate bytes and traversal depth.
- Keep the adapter read-only; no shell, writes, process execution or implicit network access.
- Bind the exact root ID, relative paths, traversal limits and adapter version into the authorized payload digest.
- Return structured evidence (relative path, content hash, byte count and safe metadata), with secret-aware redaction before model context is built.
- Revalidate project status, registration status and live agent lease immediately before each read.

## Correct implementation order

1. Project registry and project-scope validation — implemented on the current branch.
2. Add a dedicated Rust folder-selection command — Linux implementation completed; other desktop platforms remain outstanding.
3. Persist an opaque project-to-root registration in the private native app-data registry — implemented; desktop register/list/revoke UI is connected. Keep absolute paths out of agent-visible project metadata and tool payloads.
4. Add the authenticated, fixed-operation runtime-to-native reverse broker. The native Unix reader primitive is authored but remains unconnected.
5. Add safe text decoding, sensitive-path exclusions and secret redaction, then register the versioned `repository.read` adapter behind live lease, authorization, approval, budget and invocation-receipt checks.

## Verification boundary

This is a source inspection and implementation record, not a runtime test. Native root registration, the Linux picker, and a private bounded Unix file-reader primitive are implemented in source; the filesystem adapter and reverse broker are not. Tests are authored but have not been executed. PR #179 remains open and unmerged.

## Native root registry progress

The native crate now includes an internal `RepositoryRootRegistry` foundation in `native/tauri/src-tauri/src/repository_roots.rs`. It persists canonical paths privately, returns opaque root IDs and safe summaries, scopes list/revoke operations to organization + venture + project, versions revocation, and uses restrictive Unix permissions and no-follow registry-file opens. Unit tests are authored for scope isolation, path non-disclosure, duplicate registration, revocation and registry symlink rejection.

The native registry is exposed only through scoped Tauri commands. Registration and revocation are guarded by runtime project permissions and exact project lookup. Linux folder selection uses Zenity/KDialog. The desktop venture overview now lists projects, creates projects for managers with project.manage, lists safe repository summaries for project.read, and exposes native register/revoke actions to project managers. The renderer never receives an absolute path. This is registration only: a bounded native Unix file-reader primitive is authored but not connected; the authenticated native reverse broker and end-to-end repository inspection remain outstanding. See [Desktop project repository management](2026-12-14-desktop-project-repository-ui.md). Rust tests and manual Linux picker behavior remain unverified because no Rust toolchain or target desktop session is available in this implementation environment.

