# Repository inspection filtering groundwork

**Date:** 2026-12-15  
**Branch:** `implementation/agent-run-leases`

## Implemented

- Added `repository_inspection_policy.rs` as a native-only pre-context filtering primitive.
- Excludes VCS internals, dependency trees, environment files, SSH/cloud credential directories, secret/credential/private/key directories, and common private-key/certificate/keystore extensions.
- Normalizes both slash styles when evaluating path components so Windows-style paths cannot bypass sensitive-name exclusions on Linux.
- Rejects binary content (NUL bytes), invalid UTF-8 and text over the 256 KiB inspection limit.
- Redacts lines containing common credential assignments, database connection strings, bearer authorization values, common provider token prefixes and cloud access-key patterns.
- Redacts PEM blocks, including their multiline contents.
- Added tests for path exclusions, alternate separators, traversal, binary/invalid text, common secret lines and PEM blocks.
- Registered the module in the native crate.

## Security limitations

This is a conservative heuristic filter, not a complete secret scanner. It can miss novel formats, encoded values, secrets split across lines or application-specific credentials; it can also redact legitimate source lines. It is not a security boundary by itself. The future broker must apply it after bounded native reads and before any bytes enter runtime/model context, while keeping authorization and scope checks independent.

## Still outstanding

- Reverse native Unix socket listener and runtime client.
- Fresh per-runtime broker capability transfer and peer credential validation.
- Live invocation receipt/run lease authorization on every read.
- Broker integration with root resolution, descriptor-relative reader and this filter.
- Aggregate scan limits, cancellation, durable evidence and runtime adapter.
- Compile and execute Rust tests; no build/test pass is claimed.
- Agent repository access remains disabled.
