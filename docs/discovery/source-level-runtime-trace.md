# Source-Level Runtime and Domain Trace

**Audit base:** `main` at `7f9df28a8a08907af1c1424b2019f34baec67a07`  
**Inspection type:** source inspection only; no tests or runtime execution  
**Purpose:** correct stale implementation documentation and trace the most important current execution boundaries.

## 1. Runtime topology

Observed startup chain:

1. Tauri 2 native host is configured under `native/tauri/src-tauri`.
2. The Rust `RuntimeManager` starts the Node runtime from `apps/runtime/src/index.ts`.
3. The native host and Node runtime communicate over a Unix domain socket.
4. The host creates a one-time capability secret and passes it to the child through an inherited file descriptor.
5. The runtime opens a local SQLite database and applies numbered migrations.
6. The desktop React UI invokes native Tauri commands; Rust forwards authenticated requests to the local runtime.

Relevant source:
- `native/tauri/src-tauri/src/lib.rs`
- `native/tauri/src-tauri/src/runtime.rs`
- `apps/runtime/src/index.ts`
- `apps/runtime/src/server.ts`
- `apps/runtime/src/database.ts`
- `apps/desktop/src/App.tsx`

The runtime is currently a local process launched by the desktop host. This source path does not establish a cloud-hosted worker/control plane or work continuing after the local host/device is unavailable.

## 2. Database migration correction

The older `docs/architecture/implementation-reconciliation.md` states that the inspected schema has migrations 1–5 and no assignment/run persistence. That statement is stale relative to the current inspected `main`.

Direct inspection of `apps/runtime/src/database.ts` confirms migrations 1–6:
- 1: organisation, task, operation, agent registry, procedure, policy, control and identity stores.
- 2: conversation store.
- 3: knowledge store.
- 4: FTS5 knowledge search.
- 5: knowledge graph.
- 6: agent execution store.

Migration 6 calls `initializeAgentExecutionStore` from `apps/runtime/src/agent-execution-store.ts`.

This correction does not mean agent execution is implemented. Migration 6 creates:
- `agent_assignments`
- `agent_assignment_events`

It does not create a persisted agent-run table, worker lease, tool invocation store, execution artifact store or durable workflow runtime in the inspected file.

## 3. Assignment versus execution

### Implemented in the inspected source

`apps/runtime/src/agent-execution-store.ts` implements:
- Assignment proposal creation.
- Idempotency key replay/conflict handling.
- Exact organisation/venture/project scope matching with the linked operation.
- Published-procedure/classified-operation and acceptance-criteria prerequisites.
- Immutable agent profile version reference.
- Tool and permission references bounded to the agent profile declarations.
- Optional budget-policy reference matching.
- Same-scope assignment dependency existence checks.
- Founder approve/reject decision with optimistic version check.
- Append-only assignment event history.

`apps/runtime/src/server.ts` exposes assignment routes:
- `agents.assignments.create`
- `agents.assignments.list`
- `agents.assignments.history`
- `agents.assignments.decide`

The UI is wired in `apps/desktop/src/App.tsx` and the Agents workspace.

### Designed but not connected as execution

`packages/contracts/src/agent-execution.ts` contains both assignment and agent-run contracts, including run statuses and a run creation command schema.

`packages/domain/src/agent-execution/index.ts` contains pure transition evaluators for assignment and run lifecycles, with guard requirements for authorization, leases, approvals, verification and cancellation.

However, the inspected `agent-execution-store.ts` persists assignments only. The inspected `server.ts` imports assignment persistence functions and exposes assignment routes, but no run creation/list/transition route or run worker was found in the inspected route sections. Therefore run contracts and transition rules must be labelled domain design/foundation, not a functioning agent execution engine.

**Critical boundary:** approval records a founder decision on an assignment proposal. It does not start an agent, reserve a budget, acquire a lease or execute a tool.

## 4. Domain source map

| Domain | Source files inspected | Current evidence and boundary |
|---|---|---|
| Organisation/workspace | `apps/runtime/src/organization-store.ts` | SQLite organisations, ventures, membership events, scope access, workspace-with-initial-venture creation. The current seed is a founder workspace/sandbox venture. Organisation administration is founder-restricted. This is not yet a proven public multi-tenant signup/invitation model. |
| Identity/session | `apps/runtime/src/identity-store.ts`, `apps/runtime/src/principal.ts` | Human identity records, password hashing with scrypt, sessions and session lifecycle events. Need further audit of credential policy, device lifecycle, MFA/passkeys, invitations and public signup. |
| Operations | `apps/runtime/src/operation-store.ts`, operations domain contracts | Scoped operation intake, classification, versioned transitions and history. It is not a durable workflow orchestrator. |
| Tasks | `apps/runtime/src/task-store.ts` | Current task representation is separate and minimal; reconcile before extending or replacing. |
| Agent profiles/skills | `apps/runtime/src/agent-registry.ts`, domain and contracts packages | Versioned agent profiles, skill versions and lifecycle/evaluation records. Profile registration does not execute an agent. |
| Assignment | `apps/runtime/src/agent-execution-store.ts` | Persisted proposals, decisions and append-only history; no persisted run execution in this store. |
| Policy/controls | `apps/runtime/src/policy-store.ts`, `control-store.ts` | Permission grants, approvals, budgets/reservations and emergency-control events exist as domain stores. Full integration into a side-effect tool broker is not established by this inspection. |
| Procedures | `apps/runtime/src/procedure-registry.ts` | Versioned procedure registry, review and publication flow. Procedure execution is not established. |
| Conversations | `apps/runtime/src/conversation-store.ts`, model gateway and server | Persistent scoped conversation records and direct model response path. Target labels do not prove agent routing. |
| Knowledge | `apps/runtime/src/knowledge-store.ts`, `knowledge-search.ts`, `knowledge-graph.ts` | Sources/documents/chunks, lexical FTS5 search, entities, claims, evidence and graph query. Need further audit of file-backed vault, semantic retrieval and context injection. |
| Desktop UI | `apps/desktop/src/App.tsx` and route components | React UI calls Tauri native commands; Vite-based build/dev scripts. |
| Native host | `native/tauri/src-tauri/src/lib.rs`, `runtime.rs` | Tauri command host and authenticated local runtime bridge. |

## 5. Important architecture implications

1. The existing local runtime is a useful foundation for local file access and offline-capable desktop operations, but it is not the always-on cloud execution layer required by the new autopilot promise.
2. The existing organisation/venture model should be generalised through deliberate domain migration, not replaced with an unrelated second hierarchy.
3. The current local founder identity and founder-only administration model must be reconciled with public signup, user membership, organisation roles, invitations, service identities and tenant administration.
4. Assignment, run, workflow, tool invocation, evidence and verification need distinct but connected lifecycles.
5. Policy and budget records are useful foundations, but authorization must be enforced at the actual side-effect boundary.
6. Existing local SQLite records and local-first operation require a clear sync and cloud data ownership model before a hosted multi-tenant product is introduced.
7. UI and diagrams must not label an assignment as “running” or “completed” until a real worker and evidence-backed verification path exists.

## 6. Additional findings: identity, policy, inference and platform constraints

### Identity and organisation administration

- `apps/runtime/src/principal.ts` creates a runtime principal with actor type `founder` or `human`, identity and a default organisation/venture scope.
- `apps/runtime/src/organization-store.ts` supports organisation and workspace creation, but the creation functions require the local founder actor.
- Scope membership is recorded as append-only events, and scope checks enforce organisation/venture membership. A complete public SaaS membership/role model, invitation lifecycle, organisation-level role permissions and tenant administration are not established by the inspected source.
- Human identities and password/session records exist, but this does not establish public self-service signup, MFA/passkeys, invitation acceptance, device management or full account recovery.

### Policy and financial controls

- `policy-store.ts` and `control-store.ts` contain permission grants, approval records, budget limits/reservations and emergency-control events.
- The inspected runtime request router imports and exposes operations, agents, assignments, procedures, conversations, knowledge and model commands. It does not import the policy-store command functions or expose a complete policy decision/tool-broker route in the inspected route map.
- Therefore the existence of policy and budget tables must not be described as a complete enforced governance system. The actual side-effect boundary, approval binding, budget reservation and emergency stop need end-to-end verification and design.

### Model inference and credentials

- `apps/runtime/src/model-gateway.ts` currently routes conversational inference to Ollama or NVIDIA NIM only.
- The model gateway is a direct inference path; it is not an agent harness or general workflow executor.
- `native/tauri/src-tauri/src/provider_credentials.rs` implements NVIDIA credential storage using Linux Secret Service / `secret-tool`. The inspected non-Linux implementation returns an unsupported error.
- `sidon-context.ts` injects founder/private/software-venture identity and explicitly tells the model that department/agent routing and execution are not connected. This is accurate for the existing product but conflicts with the new general-purpose public product target and must be replaced only after the new identity/workspace/context policy is designed.

### Platform and product consequences

- The current desktop manifest uses Vite and Tauri API; the Tauri configuration points to the Vite development server and a compiled frontend directory.
- Native credential storage is Linux-specific in the inspected code. Cross-platform secret storage, mobile secure storage and web credential handling need separate designs.
- Android background execution is OS-constrained; it should not be treated as the always-on host for durable business workflows. The cloud runtime and push notification path must be evaluated separately.
- The current system context and prompt assume a founder and venture. Generalising the product requires a principal/workspace context model that supports individuals, sole operators, businesses, teams and organisations without leaking data across scopes.

## 7. Remaining source audit

This trace is intentionally incomplete. The next audit pass must inspect:
- Full package and source file inventory.
- Every runtime request route and every Tauri command.
- Every schema/migration and migration test.
- Authentication and principal derivation end-to-end.
- Policy evaluation, approval storage and emergency stop consumption.
- Model gateway/provider routing and credential storage.
- All knowledge evidence/claim review rules and retrieval context assembly.
- UI routes, screen components, design tokens and responsive behavior.
- CI workflow definitions, package lock consistency and actual failed-job evidence.
- Search for any remaining Capacitor packages, imports, native projects or configuration.
- Any existing integration, payment, CRM, calendar, file-storage or notification code not covered by the inspected files.
