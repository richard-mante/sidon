# Native repository broker protocol groundwork

**Date:** 2026-12-15  
**Branch:** `implementation/agent-run-leases`

## Implemented

- Added `repository_broker_protocol.rs` as a transport-independent version 1 wire contract.
- Requests are strict typed JSON with unknown fields denied.
- The only accepted operation is `repository.read`.
- Requests bind request ID, capability, organization, venture, project, root ID/version, invocation ID, relative path and maximum file bytes.
- Four-byte big-endian length-prefixed frames are capped at 16 KiB before allocation.
- Per-file request limits are capped at 1 MiB.
- Capability comparison avoids content-dependent early exit.
- Wire validation rejects absolute paths, traversal segments, alternate-separator traversal, empty components, NULs, drive prefixes and oversized paths.
- Added tests for fixed-operation enforcement, capability mismatch, stale protocol versions, invalid identifiers, path traversal, bounds, malformed frames and unknown JSON fields.
- Registered the protocol module in the native crate.

## Not implemented

- No Unix listener, peer credential check or runtime client.
- No broker capability transfer for this channel yet.
- No live invocation receipt validation or runtime authorization callback.
- No content redaction, aggregate scan limits, cancellation, evidence persistence or production adapter.
- Agents still cannot read registered repository contents.

## Verification

Tests are authored only. The environment used for this repository work has no confirmed Rust toolchain, so no Cargo build or test result is claimed. PR #179 remains open and unmerged.
