# Repository inspection prerequisites

**Date:** 2026-12-14  
**Status:** Architecture inspection complete; implementation intentionally blocked on trusted project-root registration.

## What the current repository provides

- SIDON has organization and venture scope records, plus personal/organization workspace identities.
- Agent assignments and run records can carry a venture and optional project identifier.
- Assignment profiles constrain project IDs, and the tool broker binds an invocation to its adapter version, payload digest, approval and live run lease.
- The native Tauri host is in `native/tauri/src-tauri`. It supervises the Node runtime and exposes a narrow command bridge.
- The runtime process currently receives only its own socket path, database path and launch capability. Its current working directory is the monorepo root used to launch SIDON, not a user-selected venture repository.

## Missing prerequisites

The current branch has no first-class project registry that associates a project ID with an organization, venture and trusted local directory. There is also no persisted repository-root mapping, native folder-selection flow, or existing filesystem capability that can be reused safely.

The optional `projectId` on an agent assignment is an authorization scope identifier only. It is not proof that a corresponding local directory exists, and it must never be converted into a path by string concatenation or guessed from a project name.

## Security decision

Do not expose a runtime command that accepts an arbitrary filesystem path from a renderer or agent. Do not register the SIDON monorepo root as a project repository by default.

The first repository inspector must be built only after the native host can obtain an explicit folder selection from the founder and register the canonical directory against a real project record. The runtime should receive an opaque root registration ID, not an arbitrary path from an agent.

At registration and every read:
- Canonicalize the selected root and requested candidate path.
- Resolve symlinks and reject any target outside the canonical root.
- Reject absolute paths, traversal segments, device files, sockets and other non-regular files.
- Open files without following symlinks where the platform supports it; defend against time-of-check/time-of-use changes.
- Enforce maximum file count, per-file bytes, aggregate bytes and traversal depth.
- Keep the adapter read-only; no shell, writes, process execution or implicit network access.
- Bind the exact root ID, relative paths, traversal limits and adapter version into the authorized payload digest.
- Return structured evidence (relative path, content hash, byte count and safe metadata), with secret-aware redaction before model context is built.

## Correct implementation order

1. Add a first-class project record scoped to organization and venture, with immutable identity and lifecycle events.
2. Add a native folder-picker command. The renderer may request a folder selection but cannot submit a trusted path directly; the native host owns the selection and canonicalization.
3. Persist an opaque project-to-root registration in the local runtime database. Keep absolute paths out of agent-visible project metadata and tool payloads.
4. Add a narrowly scoped runtime read service that resolves only registered root IDs and enforces path containment and resource limits.
5. Register the versioned `repository.read` adapter and test it against temporary roots, traversal, symlink escapes, unregistered roots, size limits, project/venture mismatch and revoked leases.

## Verification boundary

This is a source inspection, not a runtime test. No filesystem adapter or root registration was added in this change. PR #179 remains open and unmerged; its existing tests have not been executed in this environment.
