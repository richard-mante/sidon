# Phase 0 — Desktop and Runtime Foundation Spike

**Status:** Implemented; acceptance verification outstanding  
**Purpose:** prove the smallest secure, durable SIDON desktop-to-runtime connection before building the full product.

## Outcome

A minimal Linux desktop application starts a separately supervised local runtime, authenticates over local IPC, displays runtime health, creates and reads a persisted task, survives runtime termination and reconnects to recovered state.

This is an engineering proof, not the first complete SIDON product interface.

## Candidate implementation to test

These are spike candidates, not accepted stack decisions:

- Desktop shell: Tauri 2.
- UI: React and TypeScript.
- Native host: Rust, using the desktop framework's narrow command interface.
- Local runtime: TypeScript on a supported Node.js LTS release; compare Bun only if it materially improves packaging, runtime behavior or resource use.
- Local persistence: SQLite.
- Linux IPC: private Unix domain socket with restricted filesystem permissions, peer verification and a per-launch authentication capability.
- Contracts: versioned, typed request/response/event schemas shared without coupling the runtime domain to UI components.

The spike should keep the runtime independently executable. Do not embed long-running agent work inside the UI or native window process.

## Why this is the first candidate

The native host needs reliable OS integration and process supervision, where Rust is a strong candidate. Agent workflows and integrations benefit from the TypeScript ecosystem. Keeping these responsibilities in separate processes allows either side to be replaced if measurements show a better option.

This is a hypothesis to test. Do not add a second language boundary inside the runtime unless a concrete requirement justifies it.

## Scope

### Include
- Minimal desktop window with runtime connection status.
- Native host process lifecycle and runtime supervision.
- Runtime health and protocol-version handshake.
- Private authenticated local IPC.
- Task create/list/get operations.
- SQLite schema and transactional task persistence.
- Structured logs with correlation IDs and no secrets.
- Graceful shutdown and forced-crash recovery.
- A small automated test suite for IPC and recovery.
- Linux development instructions and reproducible build commands.

### Exclude
- Agent reasoning and model calls.
- Venture management UI beyond a synthetic organization/venture fixture.
- Remote services, cloud sync and SaaS tenancy.
- Mobile applications.
- Voice.
- Arbitrary shell, filesystem or network tools.
- Production integrations and external side effects.
- Final visual design system.

## Vertical proof

1. Launch the desktop application.
2. Native host starts the runtime with a fresh session capability.
3. Runtime opens its database and reports readiness.
4. Desktop displays runtime version, health and protocol version.
5. Owner creates a task with a title and description.
6. Runtime validates scope and persists the task.
7. UI reads the task back from the runtime.
8. Force-terminate the runtime process.
9. Host detects process exit and reports a recoverable degraded state.
10. Host restarts the runtime and establishes a new authenticated session.
11. UI reloads the task and verifies that it was not lost or duplicated.
12. Attempt an unauthenticated connection and verify denial.

## Acceptance gates

- Desktop window and runtime are separate processes.
- Renderer has no arbitrary process, filesystem or secret-store capability.
- Runtime IPC is unavailable to a different local OS user.
- A client without the session capability is rejected.
- Session capability is not exposed in command-line arguments, renderer state or logs.
- Runtime health handshake validates protocol compatibility.
- Invalid messages, oversized payloads and unknown operations are rejected.
- Task writes are transactional and idempotent.
- Forced runtime termination does not lose committed tasks.
- Restart creates a new session capability and invalidates the old one.
- No unauthenticated localhost HTTP control server is introduced.
- Build and test instructions work on the agreed Linux environment.

## Deliverables

1. Minimal desktop application and native host.
2. Independently executable local runtime.
3. Versioned IPC contract and generated/shared types if useful.
4. SQLite migration and repository layer.
5. Process supervision and restart behavior.
6. IPC authentication and negative security tests.
7. Crash/recovery tests.
8. A short benchmark report: startup time, idle memory, task round-trip latency, restart recovery time and package size.
9. Findings and recommendation for ADR 0007.

## Exit decision

The spike's implementation exists in the repository, but its acceptance decision remains open until the required founder-machine and CI evidence is available. The verification outcomes are:

- **Pass:** accept the tested boundary and proceed to the agent/tool-broker vertical slice.
- **Conditional pass:** retain the architecture but revise the transport, packaging or process model and rerun failed tests.
- **Fail:** reject the candidate implementation and compare alternatives before building product features.

Do not mark ADR 0007 accepted merely because the demo launches. All security and recovery gates must pass.
