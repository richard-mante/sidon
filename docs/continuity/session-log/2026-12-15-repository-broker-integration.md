# Repository broker and governed adapter integration

**Date:** 2026-12-15  
**Branch:** `implementation/agent-run-leases`

## Implemented in this session

- Added a second, independent 32-byte random capability channel to the native runtime launcher. The capability is transferred over its own inherited socketpair/file descriptor; only the FD number is present in the child environment.
- Added a private Linux Unix-domain socket broker with mode 0600, exact runtime PID/effective-UID verification via `SO_PEERCRED`, bounded framed requests/responses and only the fixed `repository.read` operation.
- Bound broker lifecycle to runtime lifecycle. Restart closes the old broker, starts a fresh runtime and capability, and binds a new listener to the new PID. Simulated crash closes the broker.
- Connected broker requests to the runtime's native-host-authenticated `repository.read.authorize` endpoint.
- Added runtime authorization that requires a started durable receipt, agent actor, exact project scope, active run/lease, approved assignment, active grants, no emergency stop, run-duration validity, exact budget reservation and current policy reevaluation.
- Added immutable authorization payload persistence (`payload_json`) with a startup schema upgrade for existing databases. This is required to compare the exact requested file/root/version/limit against the approved payload rather than relying only on project-level permission.
- Native broker checks exact root registration/version before and after I/O, and runtime authorization before and after I/O.
- Added the runtime-side bounded framed Unix-socket client and registered `repository.read@1.0.0` in an internal tool adapter registry.
- Extended tool adapter outcomes with transient output so filtered source text is returned to the agent executor but not persisted in durable invocation receipts. Durable receipt metadata contains path-relative evidence, byte count and hash only.
- Added tests for broker client framing/response checks, adapter payload constraints, transient output handling, adapter registration, missing receipts and invalid native-host authorization payloads.
- Updated architecture documentation.

- Added a native-only directory inventory primitive using descriptor-relative directory handles. It lists regular-file relative paths only, prunes excluded directories before descent, never follows symlinks, caps depth at 8, file results at 5,000 and total visited entries at 20,000, and reports depth truncation explicitly. It is not yet exposed through the broker protocol or a runtime adapter.

## Still not end-to-end

The repository has no complete agent execution loop wired to `dispatchRuntimeToolInvocation`. The registry and internal dispatch entry point are ready for that integration, but no agent currently invokes repository.read through a running worker. Repository access is not yet an enabled user-facing agent capability.

## Remaining

- Connect the governed orchestration entry point to the actual agent worker loop/scheduler; pass worker lease credentials from the active worker.
- Expose the native bounded inventory primitive through a separately authorized broker operation/runtime adapter; add an explicit cancellation protocol. The native primitive currently exists but is not agent-accessible.
- Add structured evidence/provenance storage.
- Improve secret scanning and adversarial integration coverage.
- Run Rust and TypeScript suites, type checks, native build and Linux/Zorin integration tests. No tests/builds were executed in this environment.
