# Repository broker protocol hardening

**Date:** 2026-12-15  
**Branch:** `implementation/agent-run-leases`

- Tightened the native broker capability contract to the 64-character hexadecimal form emitted by the runtime launcher (32 random bytes encoded as hex).
- Added response validation that binds every response to the originating request ID, rejects mismatched protocol versions, enforces mutually exclusive success/error payload shapes, and bounds encoded file content.
- Added base64 character, length and padding-shape validation before any caller decodes returned content.
- Split frame limits: request frames remain capped at 16 KiB; response frames allow up to 1.5 MiB so a bounded 1 MiB file can be represented in base64 with JSON framing overhead.
- Added tests for response identity, malformed response shapes, encoded-content bounds, capability length and larger response frames.

## Security / integration status

This is protocol hardening only. No listener or agent-facing read path is enabled. The runtime launcher already transfers its launch capability over an inherited descriptor; a future broker capability must use its own dedicated inherited descriptor and must not be placed in argv or renderer state. Runtime-side authorization must validate the receipt, active lease, assignment, project scope and current policy on every read.

No Rust build or tests have been run in this environment.
