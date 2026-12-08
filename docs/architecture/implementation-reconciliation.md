# Runtime and organization implementation reconciliation

**Audit date:** 2026-12-08  
**Audited base:** `main` at `81ecc56904026ad6b33a96bc34912c079ff735be`  
**Purpose:** establish what is actually connected before extending SIDON into a functioning AI-operated organization. This is a source inspection, not a test or runtime verification report.

## Executive finding

SIDON already has meaningful, separate foundations for organization/venture scope, durable operations, agent profiles and skills, policy/approvals, procedures, conversations, and source-backed knowledge. The problem is not an absence of all these pieces. The problem is that the durable concepts are not yet connected through an executable assignment/run lifecycle.

The current implementation must therefore be extended as a connected vertical slice. Do not add a second organization, operation, task, agent, policy, procedure, or knowledge model to work around the existing ones.

## Verified implementation map

| Domain | Existing source of truth | What is implemented | Important boundary |
|---|---|---|---|
| Organization and venture | `organization-store.ts`, organization contracts | SQLite organizations, ventures, founder membership events, scope resolution and access checks | Department is not yet a persisted first-class entity. |
| Operations | `operation-store.ts`, operation contracts, operations domain state machine | Idempotent scoped intake, classification against a published procedure, versioned lifecycle transitions, append-only transition/event history | No durable agent assignment, execution run, workflow graph, artifact/evidence repository or independent verification record is connected to an operation. |
| Tasks | `task-store.ts`, task IPC | Separate scoped, idempotent task rows | Task currently has only `queued` status and basic title/description. It is not a workflow engine and is not linked to an operation, agent, run, dependency or handoff. Do not treat it as the future orchestration model without an explicit reconciliation decision. |
| Agents and skills | `agent-registry.ts`, agent-capability contracts, lifecycle domain | Immutable skill versions, evaluation records, skill lifecycle events, versioned agent profiles, skill assignments, agent lifecycle events; profile list/get/create IPC | No assignment/run store, agent harness, model/tool execution loop, run conversation, durable trace, handoff, pause/cancel, or department membership/routing. Profile creation is not execution. |
| Policy and approvals | `policy-store.ts`, policy contracts, policy domain | Permission grants, revocation events, approval requests/decisions, policy evaluation, budget/emergency-stop inputs | These are internal runtime modules. The inspected IPC route switch does not expose policy grant/approval/decision operations or a tool broker. No side-effect execution path consumes a complete policy decision yet. |
| Procedures | `procedure-registry.ts`, procedure contracts | Versioned procedures, review records, lifecycle events, publication requests and human publication decisions; operations can require published procedure versions | Procedure execution is not implemented as durable agent runs. |
| Conversations | `conversation-store.ts`, conversation IPC and desktop UI | Venture-scoped persistent threads/messages, central/venture/department/agent target labels, Ollama/NVIDIA reply generation, trusted SIDON identity and venture context | Reply generation is direct model inference. Target labels do not create department/agent runtime routing. No durable operation is created from an ordinary chat request and no agent harness is invoked. |
| Knowledge | `knowledge-store.ts`, `knowledge-search.ts`, `knowledge-graph.ts` | Scoped document/source/chunk ingestion, lexical search, entities, evidence-backed claims, human review and graph projection from accepted claims | Retrieval is not injected into conversation or agent-run context as a governed, provenance-carrying context package. Semantic/vector retrieval and file-backed vault remain outstanding. |
| Desktop | `App.tsx`, Operations/Agents/Ventures pages, Conversation workspace | Real operation intake/history inspection/cancellation; real agent profile creation/listing; venture/scope controls; persistent conversational interface | The Operations page explicitly states it does not imply agent execution. The Agents page explicitly states profile creation does not enable model execution, tools or activation. No agent execution workspace exists. |
| Runtime persistence | `database.ts` | SQLite migrations 1–5 initialize organization/task/operation/agent/procedure/policy/control/identity/conversation/knowledge stores | No assignment/run/workflow/artifact/outbox schema is present in the inspected migrations. |

## Runtime route inventory

The authenticated runtime currently exposes route families for:
- identity creation/list/status/credential reset;
- operation create/list/get/history/classify/transition;
- agent profile create/list/get;
- procedure create/list/get/history/review/publication request/publication decision/lifecycle;
- conversation create/list/get/message list/message create/reply;
- knowledge document/source/search/entity/claim/review/graph operations;
- model-specific NVIDIA capabilities and Ollama status/inventory;
- basic task create/list;
- workspace/organization/venture creation, scope listing and membership changes.

The inspected route switch has no agent assignment/run routes, department routes, workflow orchestration routes, policy/approval management routes, tool discovery/registration/invocation routes, artifact repository routes, or repository onboarding routes.

## Canonical relationship gaps

The product hierarchy is organization → venture → department → agent → assignment → run → workflow/event, with Knowledge and Operations connected through stable, scoped references. The code currently has:
- organization → venture scope;
- venture-scoped operations;
- venture-scoped agent profiles;
- separate task rows;
- independent policy/procedure registries;
- conversations with target metadata;
- independent Knowledge records.

The missing links are the central engineering work:
1. Department identity and membership/functional routing.
2. Operation-to-assignment relationship, including agent profile version, objective, inputs, dependencies, acceptance criteria, limits and assignment state.
3. Durable run identity and lifecycle, checkpoints, lease/heartbeat, cancellation, retry/recovery, usage, traces and events.
4. Typed handoffs and operation dependencies.
5. Tool catalogue and fail-closed broker which re-evaluates scope, grant, risk, budget, approval, environment and emergency stop immediately before every side effect.
6. Artifact/evidence records with immutable provenance, content digests and links to operation, assignment and run.
7. Independent acceptance-criteria verification before an operation can complete.
8. Context assembly that retrieves only authorized, venture-scoped Knowledge and includes provenance in model/agent runs.
9. Event-derived Operations Universe projections and live drill-downs over these canonical records.

## Important architectural decisions for the next slice

### Keep operations as the durable request and outcome aggregate

Use the existing operation as the founder's durable objective, lifecycle and acceptance-criteria boundary. Do not overload the simple `tasks` table to become an agent-run engine. Before adding tables, inspect the complete current migrations and stores and write explicit foreign-key/scope invariants.

### Add assignments and runs as separate, linked concepts

An assignment is a bounded delegation of part of an operation to one versioned agent profile. It should carry scope, objective, typed input references, dependencies, acceptance criteria, permitted capability references, budget/time/concurrency limits, requested actor and status.

A run is one actual attempt to execute an assignment. Retries must be new or explicitly versioned attempts with durable linkage; never overwrite the evidence of a prior attempt. Runs need append-only events and durable checkpoints, and must be resumable/cancellable under trusted runtime control.

### Make the tool broker the only side-effect boundary

Models propose tool calls; they do not authorize them. The broker must resolve the authenticated principal and run lease, verify operation/assignment/agent scope, check a current permission grant and tool allowlist, validate the exact payload digest, estimate and reserve budget, evaluate risk/environment, require an exact-payload unexpired human approval where policy says so, check emergency stop, then execute in an isolated adapter and persist the result/evidence. Fail closed on missing or stale facts. Do not enable unrestricted shell, filesystem writes, network access, installs, purchases, messages or production changes.

### Treat conversation as an interface to the organization, not an execution substitute

Keep the current persistent conversation system. Add an intent/operation handoff layer so an accepted founder request becomes a durable operation and a visible plan. The assistant can discuss, clarify and report, but model text alone must not advance operation state or claim agent work occurred.

### Connect Knowledge by scoped context packages

Create a reusable retrieval/context assembly boundary for conversations and agent runs. Every included document, chunk, claim or decision must retain its venture scope, source reference and provenance. Retrieval must not silently broaden across ventures.

## Recommended first end-to-end vertical slice

Build one deliberately narrow workflow before department-wide automation:

1. Founder submits an engineering/research objective in conversation or the Operations surface.
2. Runtime persists a scoped operation with explicit acceptance criteria and an idempotency key.
3. A founder-authorized assignment binds that operation to an existing proposed/active versioned agent profile and records a bounded objective, inputs, permitted tools and limits.
4. The runtime creates a durable run and builds a minimal venture-scoped context package from approved Knowledge sources.
5. The agent may reason and propose actions. Every tool call goes through a fail-closed broker and produces a durable event.
6. Outputs are persisted as artifacts/evidence with content digests and source/run provenance.
7. A separate validator checks every mandatory acceptance criterion and records evidence; agent self-attestation is insufficient for independent criteria.
8. Runtime transitions the operation only when trusted guards are satisfied; otherwise it blocks, requests approval/input or escalates.
9. SIDON reports the actual outcome, files/artifacts, test evidence, cost/usage, unresolved risks and next CEO decision.
10. Desktop views show the same operation, assignment, agent, run, timeline, evidence and controls; pause/cancel controls call the runtime, not local UI state.

For the first implementation, prefer a read-only or tightly sandboxed repository-inspection task. Do not permit arbitrary dependency installation, scripts, network access or file modifications in the initial run.

## Explicit non-goals for this slice

- No autonomous opportunity discovery or scheduled research yet.
- No broad agent-to-agent free-form delegation.
- No unrestricted terminal, filesystem or network tools.
- No department UI made of static template cards.
- No new parallel task/operation system.
- No claims of autonomous execution based on conversation replies or agent profile status.

## Verification boundary

This audit inspected the current source and repository tree through GitHub. It did not run the app, SQLite migrations, tests, typecheck, desktop build, Rust checks, or visual review. The statements above describe source-level implementation and connection boundaries only. A successful merge or the presence of tests must not be reported as a passing test run.


## First assignment/run domain boundary

The next code slice adds a shared Zod contract module at `packages/contracts/src/agent-execution.ts` and a pure lifecycle evaluator at `packages/domain/src/agent-execution/`.

The contracts now define bounded assignment inputs, explicit versioned agent profile references, operation/scope linkage, dependency and acceptance-criteria references, allowed tool and permission references, budget/time/attempt limits, assignment decisions, run records, idempotent run creation, run transitions and append-only execution-event envelopes.

The pure state machines require:
- an authenticated founder decision before an assignment is approved or rejected;
- satisfied dependencies, available capabilities and a budget reservation before an assignment becomes ready;
- a current execution lease before assignment activation or run execution;
- a recorded approval before resuming an approval-waiting run;
- independent verification before assignment/run completion;
- an explicit cancellation request before cancelling an assignment or run.

This is **implemented domain foundation only**. No assignment/run SQLite persistence, runtime IPC, native command, tool broker, run worker, lease implementation, artifact store or desktop execution workspace is added by this slice. The guards are domain requirements, not proof that a trusted runtime currently supplies them. Persistence must perform atomic optimistic-version checks and derive guard facts from trusted services rather than renderer/model payloads.
