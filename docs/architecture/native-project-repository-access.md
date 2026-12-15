# Native project repository access boundary

**Date:** 2026-12-15  
**Status:** Broker and governed read adapter implemented on `implementation/agent-run-leases`; end-to-end agent execution and verification remain outstanding.

## Context

The Tauri host owns filesystem authority and supervises the Node runtime. A project ID is not filesystem authority. The renderer and agent must never submit an arbitrary absolute path and thereby obtain local file access.

## Trust boundaries

1. **Native host owns location authority.** A Rust-only folder-selection command obtains the founder's selection. Rust canonicalizes and validates the directory, creates an opaque root-registration ID, and persists the canonical path in a native-private registry. The renderer receives only the ID and safe display metadata.
2. **Runtime owns agent governance.** The runtime verifies the durable invocation receipt, exact approved adapter payload, active run lease, assignment, project scope, current permission grants, emergency stop, approval and budget reservation. The check is repeated before and after each native file read.
3. **Native host owns filesystem reads.** A private Linux Unix-domain socket accepts one fixed `repository.read` operation. The runtime process is authenticated using Linux peer credentials (exact child PID and effective UID) and a fresh 256-bit capability transferred over a dedicated inherited descriptor. The native host resolves the exact root registration and performs a descriptor-relative no-follow file read.
4. **Filtered content returns to the governed runtime.** Sensitive paths, binary/invalid UTF-8 and common secret patterns are rejected or filtered before text crosses the broker. The runtime adapter returns source text as transient tool output; the durable receipt stores only bounded metadata and a content hash, not source content or absolute paths.

## Broker channel

Implemented on the branch, not yet verified:

- Native creates a private Unix socket under the app-data runtime directory; the directory is mode 0700 and the socket mode 0600.
- Every runtime process start receives a fresh 32-byte repository capability over a dedicated inherited socketpair/file descriptor. Only the descriptor number is in the environment; the capability itself is never placed in argv or renderer state.
- The broker validates protocol version, capability, strict JSON fields, request identity, scope IDs, root version, relative path and byte limit.
- Linux `SO_PEERCRED` must match the exact runtime child PID and effective UID.
- Only `repository.read` is accepted. There is no generic filesystem, shell, process, write or path-resolution operation.
- Runtime authorization is called before and after native I/O. The native host also resolves the root registration again after I/O, so revocation/version changes prevent content from being returned.
- Runtime restart stops the old broker, creates a new runtime/capability and starts a listener bound to the new PID. Simulated runtime crash closes the broker.
- Request frames are capped at 16 KiB; response frames at 1.5 MiB. The current native read path is capped at 256 KiB per file and is sequential.

## Invocation and exact-payload binding

The runtime persists the canonical adapter identity and exact approved payload alongside each immutable authorization. This allows the native broker authorization endpoint to verify that the requested `organizationId`, `ventureId`, `projectId`, `rootId`, `rootVersion`, `relativePath` and `maxBytes` match the approved payload. A project-level permission alone is not enough to read a different file.

Each read requires:

- a durable invocation receipt in `started` state for adapter `repository.read`;
- an `allow` authorization whose exact adapter version and payload match;
- agent identity, operation and project scope matching the stored authorization;
- a running agent run with a current, unexpired lease;
- an approved assignment that explicitly grants `repository.read` and remains in the same active project;
- active profile and permission grants, no emergency stop, an unexpired run duration and the exact active run budget reservation;
- a current policy reevaluation recorded in the append-only authorization event stream.

A completed, failed, unknown, replayed or mismatched receipt cannot authorize a new read. A missing/legacy authorization payload fails closed.

## Filesystem safety

- The root registry stores canonical paths privately and exposes only opaque IDs.
- Root resolution requires exact organization/venture/project/root/version, active status and matching device/inode identity.
- Reads use descriptor-relative traversal with no-follow semantics, reject traversal and symlinks, and open regular files only.
- Sensitive path exclusions, strict text decoding and conservative secret redaction are applied before return.
- The current secret filter is heuristic defence in depth, not a complete secret scanner.
- The native broker handles one explicitly requested file per request; the governed adapter can submit an approved list of up to 20 explicit relative paths sequentially.
- A native-only directory inventory primitive now enumerates regular-file relative paths using descriptor-relative directory handles, refuses symlinks, prunes excluded paths before descent, caps depth at 8, file results at 5,000 and total visited entries at 20,000. It reports depth truncation explicitly and fails rather than silently returning a partial result at the file/entry ceiling.
- The inventory primitive is exposed through a separately authorized broker operation and runtime adapter. It does not read file contents. Explicit multi-file reads retain the 1 MiB aggregate returned-byte ceiling and 30-second total deadline. Cancellation is currently deadline/connection-close based rather than a separate cancellation protocol.

## Runtime adapter status

- The runtime creates a private `ToolAdapterRegistry` and registers `repository.read@1.0.0`.
- The adapter passes its durable receipt ID as the broker invocation identity.
- Tool adapters can now return transient output separately from the durable receipt; the source text is not persisted in the receipt.
- `executeAgentToolInvocation` is an internal governed orchestration entry point: it validates the worker lease, records the exact payload authorization and dispatches through the adapter registry. `dispatchRuntimeToolInvocation` remains the lower-level dispatch primitive. Neither is a renderer RPC.
- The current repository still has no complete agent execution loop/scheduler that calls this orchestration entry point. Therefore, repository inspection is not yet an end-to-end agent capability and must not be advertised as enabled.

## Remaining work

1. Connect the governed adapter dispatch entry point to the actual agent execution/worker loop, including authorization creation and lease credentials.
2. Add an explicit cancellation protocol for repository inspection and inventory. The current implementation uses bounded deadlines and connection closure.
3. Persist structured inspection evidence/provenance without storing raw source content or absolute paths.
4. Strengthen secret scanning and add adversarial tests for credential leakage, payload substitution, stale/replayed receipts, lease expiry, root revocation, wrong PID/UID, malformed frames, symlink races and runtime restarts.
5. Run Rust tests/build, runtime TypeScript tests/type checks and Linux desktop integration tests. Tests authored in this branch have not been executed; no build/test pass is claimed.

## Explicit non-goals

- No arbitrary renderer filesystem access.
- No agent-supplied absolute paths.
- No default access to the SIDON checkout.
- No shell, write, execution, dependency installation, network or implicit git capability.
- No agent-accessible directory inventory until broker authorization, protocol framing and runtime adapter integration are complete.


## Governed repository inventory adapter

The bounded native inventory primitive is now exposed as a distinct `repository.inventory@1.0.0` agent tool. Its protocol operation is separate from `repository.read`; the request carries only the exact organization, venture, project, root registration/version, invocation receipt, and bounded depth/entry limits. It cannot supply arbitrary paths or request file contents.

The runtime authorizes inventory against a started durable invocation receipt, the exact adapter/version and approved payload, the active project-bound agent lease, assignment tool allowlist, current permission grants, approval, emergency stop and budget reservation. The native broker repeats this authorization before and after descriptor-relative inventory and rechecks the registered root version. Inventory results contain only filtered relative paths and a truncation indicator; path lists are transient tool output and are not copied into durable receipt metadata. Reading any listed file still requires a separate `repository.read` invocation whose approved payload explicitly names the file path.

Limits remain depth 8, 5,000 files, 20,000 visited entries, and a bounded response payload. The inventory operation does not expose directory enumeration to the renderer and does not read file contents. The agent execution scheduler/worker loop is still not wired to invoke the governed tool entry point automatically; this adapter is available to that future worker integration.

## Agent run worker loop integration

The runtime exposes internal-only `runNextAgentRun` and `startAgentRunWorker` entry points. A bounded oldest-first queue query selects queued runs; the worker claims one run, validates the assignment/profile/operation context, renews the lease while the trusted executor runs, and exposes tool calls only through `executeAgentToolInvocation` with the current worker ID and lease token. Successful execution submits a bounded summary/evidence-reference package to independent verification.

Executor or heartbeat failure conservatively interrupts the run and blocks its operation for founder reconciliation. The unused reservation is released only when no tool receipt is started/unknown; otherwise it remains held for reconciliation. Verification handoff is rejected while any tool receipt for the run has an uncertain outcome. Automatic retry remains disabled.

The executor is currently a JavaScript function supplied inside the trusted Node runtime process; it is not injected across the Rust/Node process boundary. The runtime does not currently start the worker loop. Agent-specific model selection, durable model-profile resolution, the model planning/tool-call driver, secure hosted-inference brokering and native-host lifecycle wiring remain unimplemented. The worker loop is not renderer RPC and does not choose or fall back between providers. See [Agent model execution: host boundary and implementation plan](agent-model-execution-boundary.md) for the required trust boundaries and release sequence.
