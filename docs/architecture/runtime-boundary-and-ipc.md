# Runtime Boundary and Local IPC Contract

**Status:** Proposed contract for the first technical proof  
**Related:** [Desktop-first architecture](desktop-first.md), [Technical evaluation plan](technical-evaluation-plan.md), [ADR 0007](../decisions/0007-initial-technology-stack.md)

## 1. Purpose

Define the trust boundary between the SIDON desktop experience, native host and local runtime before implementation begins.

This contract is independent of the final programming language and desktop framework. It specifies responsibilities, lifecycle, command semantics and security properties. Transport and implementation details remain subject to the technical spike.

## 2. Process boundaries

### Desktop experience

The desktop UI is an untrusted presentation client. It:
- Displays organization, venture, project, task, run, approval and artifact state.
- Sends typed commands through the native host's narrow IPC surface.
- Subscribes to authorized state changes and runtime status.
- Validates input for usability, but is never the authority for permissions.
- Does not hold model-provider credentials, integration secrets or runtime master credentials.
- Does not execute agents, own durable workflow state or call arbitrary shell commands.

A compromised renderer must not gain arbitrary filesystem, process, network or secret-store access.

### Native host

The native host is the desktop's privileged boundary. It:
- Owns application lifecycle, windows, menus, notifications and OS integration.
- Authenticates and supervises the local runtime process.
- Exposes a small allowlisted command/event API to the UI.
- Validates message shape, size, protocol version and caller context.
- Requests secrets from OS-backed secure storage when needed.
- Does not implement agent reasoning or long-running business workflows.
- Cannot bypass runtime policy for agent-originated side effects.

The host must not expose generic process execution, arbitrary filesystem access, unrestricted HTTP, or a general-purpose secret-reading API to the renderer.

### Local runtime

The runtime is the durable execution service. It:
- Owns organization and venture domain operations.
- Persists task, workflow, run, approval, artifact metadata and audit state.
- Schedules and resumes durable workflows.
- Runs the agent harness and model gateway.
- Enforces budgets, scopes and policy before tools execute.
- Brokers all integrations and side-effecting tools.
- Records traces, usage, provenance, outcomes and failures.
- Exposes a versioned, narrow local protocol to the native host.
- Recovers committed work after process restart.

The runtime is not a model with direct database or machine privileges. Model output is untrusted input to runtime-controlled validators and policy checks.

## 3. Trust flow

1. User interacts with the desktop UI.
2. UI submits a typed command to the native host.
3. Native host validates the UI-facing command and caller/session context.
4. Native host sends a versioned request over authenticated local IPC.
5. Runtime validates identity, protocol, organization/venture scope and command schema.
6. Runtime applies domain rules and policy.
7. Runtime persists the state transition and audit event transactionally.
8. Runtime emits a result/event to the native host.
9. Host forwards only authorized, sanitized state to the UI.

Agent tool calls use a separate internal path: agent → tool broker → policy engine → integration adapter. They must never be routed through renderer privileges or treated as trusted because the model requested them.

## 4. Proposed Linux transport for the spike

**Candidate:** Unix domain socket located inside a private per-user runtime directory.

Expected properties:
- Socket and parent directory are owned by the current user.
- Parent directory permissions are restricted (target 0700); socket permissions are restricted (target 0600).
- Socket path is created under an OS-provided per-user runtime directory where available, not a predictable world-writable shared path.
- Runtime validates peer credentials where the platform exposes them.
- Host and runtime perform an authenticated handshake using a high-entropy, per-launch capability delivered through a private process channel (for example, an inherited pipe), not command-line arguments or environment variables visible to unrelated processes.
- Capability is scoped to that host/runtime session, rotated on restart and never logged.
- Requests include protocol version, request ID, deadline and bounded payload.
- Runtime rejects unknown message types, oversized payloads, invalid scopes and stale protocol versions.
- Runtime does not bind a network listener for local control.

This is a spike target, not a claim that Unix sockets alone defend against every process running under the same OS user. Same-user compromise remains a threat to document; OS account isolation, process sandboxing and secret protection must be evaluated separately.

If the desktop framework or target distribution cannot provide a secure inherited channel and peer verification, compare an authenticated loopback alternative with strict binding, origin validation and browser cross-origin protections. Never fall back to an unauthenticated localhost API.

## 5. Protocol envelope

Every request and response uses a versioned envelope. Exact serialization (JSON, MessagePack or another format) is an implementation choice to benchmark.

### Request fields
- protocol_version: major/minor protocol version.
- request_id: unique identifier for correlation and deduplication.
- operation: allowlisted command name.
- issued_at: timestamp.
- deadline_at: request expiry/deadline.
- organization_id: explicit organization scope.
- venture_id: required for venture-scoped operations; absent only for organization-level operations.
- payload: operation-specific validated data.
- idempotency_key: required for commands that may be retried and mutate state.

### Response fields
- protocol_version: negotiated protocol version.
- request_id: original request identifier.
- status: ok, accepted, rejected, conflict or error.
- result: typed result for successful operations.
- error: stable machine-readable code and safe user-facing summary for failures.
- trace_id: trace correlation reference where applicable.

### Event fields
- event_id: unique event identifier.
- event_type: allowlisted event type.
- occurred_at: event timestamp.
- organization_id and optional venture_id: scope.
- sequence: monotonic sequence within the relevant stream.
- payload: typed event data.
- trace_id: causal trace reference.

Never include raw secrets, full credential values or unnecessary sensitive source content in protocol messages or diagnostics.

## 6. Initial command surface

The first proof should implement only the smallest necessary command set:

| Command | Purpose | Side-effect profile |
|---|---|---|
| runtime.health.get | Runtime status, version and readiness | Read-only |
| runtime.capabilities.get | Supported protocol and feature capabilities | Read-only |
| task.create | Create a bounded task in an authorized scope | Internal write |
| task.get | Read task state | Read-only |
| task.list | List tasks visible to the caller's scope | Read-only |
| run.start | Start an eligible bounded run | Internal execution |
| run.get | Inspect run status | Read-only |
| run.cancel | Request cancellation of an eligible run | Controlled internal write |
| run.events.subscribe | Subscribe to authorized run events | Read-only stream |
| approval.get | Inspect an approval request | Read-only |
| approval.decide | Record an authorized human decision bound to the exact action payload | Consequential authorization |
| artifact.get | Read an authorized artifact reference/metadata | Read-only |

No generic command such as tool.call, shell.exec, filesystem.read, filesystem.write or secret.get is exposed to the renderer.

## 7. Runtime lifecycle

### Startup
1. Native host determines the installation and runtime version.
2. Host creates a private runtime communication directory.
3. Host starts the approved runtime executable with a restricted environment and working directory.
4. Host passes a fresh session capability through a private inherited channel.
5. Runtime validates its configuration, opens the database, applies safe migrations and performs integrity/readiness checks.
6. Runtime binds its private IPC endpoint and authenticates the host.
7. Host verifies runtime identity, protocol compatibility and health before marking the application ready.

If any security check fails, the host must not silently downgrade to an insecure transport or unrestricted mode.

### UI close and background operation
- Closing the main window does not automatically terminate an active runtime when the owner has explicitly enabled background operation.
- If background operation is disabled, the host asks the runtime to stop accepting new work, then performs a bounded graceful shutdown.
- Active workflows are checkpointed and left in a recoverable state.
- The owner must be able to inspect whether work continues in the background.
- No hidden background execution is permitted.

### Shutdown and restart
- Host sends a graceful shutdown request with a deadline.
- Runtime stops scheduling new work, checkpoints eligible workflows and closes storage cleanly.
- If the process crashes or is force-killed, committed database state remains authoritative.
- On restart, runtime recovers eligible work and reconciles in-flight tool actions using idempotency and external-state checks.
- Irreversible actions must not be replayed blindly.

## 8. Durability and event delivery

- Database commit is the source of truth; in-memory events are not durable state.
- State mutation and its audit/outbox event should be committed atomically.
- Event delivery may be at-least-once; consumers must deduplicate by event ID or sequence.
- Commands that mutate state require idempotency semantics.
- A client reconnects by requesting a snapshot and then subscribing from a known sequence.
- Event gaps trigger resynchronization; the UI must not assume it has a complete history.
- Cancellation is a request, not proof that an already-issued external side effect was reversed.

## 9. Security requirements

- Runtime re-authorizes every command and tool operation; UI visibility is not permission.
- Organization and venture scope are derived from authenticated identity and validated against the requested resource. A caller cannot gain access by changing an ID in the payload.
- Approval is bound to the exact action payload, target, venture, run, policy version, expiry and expected cost.
- Payload or target changes invalidate the approval.
- No model output can mint, expand or reuse an approval.
- No secrets in prompts, command-line arguments, logs, crash dumps or renderer state.
- Bound request size, event rate, concurrent streams, execution time and queue growth.
- Validate all paths and artifact references against authorized roots.
- Treat retrieved documents, web content, repository text and tool output as untrusted data.
- Provide a host-level emergency stop/revoke path that does not depend on a healthy model.

## 10. First IPC acceptance tests

The runtime boundary is not accepted until automated tests demonstrate:
1. Renderer cannot invoke arbitrary process execution or read arbitrary files.
2. A process without the host session capability cannot authenticate to the runtime endpoint.
3. A different local OS user cannot connect to the private socket.
4. Invalid protocol versions and oversized payloads are rejected safely.
5. Replayed mutation requests do not create duplicate tasks or duplicate side effects.
6. A request with another venture's identifier is denied.
7. Runtime restart invalidates the previous session capability.
8. Runtime crash does not lose committed task or audit state.
9. Reconnection obtains a consistent snapshot and resumes event delivery.
10. Approval for one payload cannot authorize a modified payload.
11. A runtime authentication failure does not trigger an insecure fallback.
12. Runtime shutdown and background behavior match the owner's explicit setting.

## 11. Open implementation questions

- Tauri 2 or another desktop shell.
- Rust native host or another supported host implementation.
- Runtime language and packaging.
- Exact Unix socket and inherited-channel implementation.
- Serialization format and schema evolution strategy.
- Database and transactional outbox implementation.
- Whether the first release runs the runtime only under the desktop host or offers an explicitly enabled user service.

Resolve these through the technical evaluation plan and record accepted choices in ADR 0007. This document defines the required boundary, not a final technology stack.
