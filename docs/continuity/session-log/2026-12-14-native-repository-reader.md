# Native repository file reader foundation

**Date:** 2026-12-14  
**Branch:** implementation/agent-run-leases  
**Status:** Bounded Unix native file-reader primitive authored; no runtime or agent access is connected yet.

## Implemented

Added native/tauri/src-tauri/src/repository_reader.rs and registered the module in the Tauri crate.

The private reader:
- Accepts only a native-resolved root path, expected device/inode identity, a relative file path and an explicit byte limit.
- Rejects empty, absolute, traversal, NUL-containing, overlong and excessive-depth paths.
- Opens the root directory and verifies its open file descriptor's device/inode identity against the registry resolution result. This closes the path-replacement gap between resolving the root and opening it.
- Traverses intermediate components with descriptor-relative openat calls and O_DIRECTORY | O_NOFOLLOW.
- Opens the final component with openat, O_NOFOLLOW and O_NONBLOCK, then verifies with fstat that it is a regular file.
- Rejects directories, symlinks, FIFOs/devices/sockets and files above the configured per-read limit.
- Reads at most max_bytes + 1 so a file that grows during the read is also rejected.
- Does not enumerate directories, follow symlinks, invoke a shell, or expose any Tauri command.

The registry resolver now returns an internal ResolvedRepositoryRoot containing path plus expected device/inode identity. The identity is checked again against the actual opened root descriptor before reading.

## Tests authored

- Regular nested file read succeeds.
- Absolute, traversal and empty paths fail.
- Intermediate and final symlinks fail.
- Directories and oversized files fail.
- FIFOs fail without blocking.
- Stale root identity fails.

These tests are not compiled or executed in this environment.

## Explicitly not implemented

- No Tauri command calls this reader.
- No runtime-to-native reverse socket or broker exists yet.
- No agent can invoke this reader.
- No recursive repository walk, file inventory, text decoding, secret redaction or model-context assembly exists.
- No Windows/macOS reader implementation exists.

The next step is the authenticated, fixed-operation reverse broker. It must be the only caller of this reader, must revalidate the agent run lease and project/root version for each request, and must return bounded file bytes rather than paths. Before content reaches a model, a separate inspection pipeline must classify file types, decode safely, exclude sensitive paths and redact secrets.
