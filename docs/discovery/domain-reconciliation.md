# SIDON Domain Model — Repository Reconciliation

**Status:** Source-inspected reconciliation snapshot; incomplete and not runtime-verified  
**Inspected ref:** `main` at the discovery baseline used for this review  
**Companion proposal:** [Canonical domain model](canonical-domain-model.md)  
**Purpose:** compare the proposed domain model with the current repository so future design preserves valid foundations and exposes actual gaps.

> This is a bounded source review, not a full security audit, migration rehearsal, build or test run. The Git tree contained 302 tracked files at inspection time. The review examined the runtime database initializer, identity and organisation stores, task/operation stores, agent registry and assignment store, policy/control stores, core contracts, domain state machines, knowledge/conversation stores and the runtime request router. Areas not examined in depth remain unknown.

## 1. Executive findings

SIDON has meaningful reusable foundations. The current implementation is not an empty shell and should not be rewritten wholesale. The strongest foundations are:
- a local SQLite runtime with numbered, transactional schema initialization;
- human identity credentials and revocable session-event history;
- organisation/venture scoping with append-only membership events;
- operation and task records with idempotency and scope checks;
- versioned agent/skill definitions and lifecycle state machines;
- persisted agent assignment proposals and append-only assignment events;
- policy, approval, budget and emergency-control stores/contracts;
- conversation and knowledge records, source metadata, full-text search and a scoped knowledge graph.

The main architectural mismatch is that the current domain assumes an organisation-plus-venture scope nearly everywhere. The proposed model requires a first-class workspace boundary that can be personal or organisational, with business/project/team/customer contexts below it. The current model also has a founder-centric actor and authority system.

The largest execution gap remains important: contracts and state machines describe agent-run lifecycle states and creation/record schemas, but the inspected runtime database/store/router currently persist and expose assignment proposals rather than a complete agent-run execution lifecycle.

## 2. Evidence and current-state inventory

| Area | Source evidence inspected | Observed state | Reconciliation |
|---|---|---|---|
| Database/migrations | `apps/runtime/src/database.ts` | SQLite `user_version`; migrations 1–6 initialise stores in transactions. Migration 6 initialises agent assignment persistence. | Preserve migration history; add future numbered migrations only. These are initializer functions, not separate SQL migration files. |
| Identity | `identity-store.ts`, `contracts/identity.ts` | Human identities, password hashing, sessions with token digests, status/credential events; actor type inferred as founder or human. | Preserve credential/session security foundations; generalise identity and actor model without making AI workers human accounts. |
| Principal | `principal.ts` | Runtime principal contains founder/human actor, identity, default organisation/venture scope and session ID. | Replace implicit default scope with explicit workspace memberships and selected workspace context over time. |
| Organisation/venture | `organization-store.ts`, `contracts/organization.ts` | Organisations, ventures, scope membership events; seeded `founder` organisation and `sandbox` venture; workspace creation requires an initial venture. | Preserve records as compatibility concepts; define mapping of organisation, workspace and venture before changing data. |
| Task | `task-store.ts` | Task table requires organisation and venture, status constrained to `queued`, idempotency key and composite venture FK. | Extend lifecycle and workspace ownership; do not equate a task row with an operation or agent run. |
| Operations | `operation-store.ts`, `contracts/operations.ts` | Rich operation lifecycle, risk, acceptance criteria, input refs, procedure ref, scope and versioning. | Strong candidate for the durable user-facing work/goal lifecycle; clarify relationship to project/task/workflow. |
| Agent/skill registry | `agent-registry.ts`, contracts and domain state machines | Versioned skills and agent profiles with lifecycle/evaluation concepts. | Preserve as worker/skill catalogue foundation; add explicit worker principal and install/ownership scopes. |
| Agent assignment | `agent-execution-store.ts`, `contracts/agent-execution.ts` | Persisted assignments and append-only events, scoped by organisation/venture; assignment creation/decision routes. | Map to Assignment. Current route requires founder actor; broaden to delegated authority under policy after governance integration. |
| Agent run | `contracts/agent-execution.ts`, `packages/domain/src/agent-execution/index.ts` | Run statuses and transition guards are defined in contracts/domain. | Do not claim durable execution: no agent-run table/store or agent-run request route was found in the inspected runtime database/store/router. |
| Governance | `policy-store.ts`, `control-store.ts`, `contracts/policy.ts`, `domain/policy/engine.ts` | Permission grants, approval records/events, budget limits/reservations, emergency-control events and a policy evaluator exist. | Preserve the primitives. The inspected runtime router has no policy/approval/budget decision endpoint or visible tool broker integration; existence of stores is not proof of enforced side-effect authorisation. |
| Conversations | `conversation-store.ts`, `contracts/conversations.ts` | Conversations/messages scoped by organisation/venture; target types central, venture, department, agent. | Preserve as communication context; decouple target routing from tenant ownership and ensure no implied agent execution. |
| Knowledge | `knowledge-store.ts`, `knowledge-search.ts`, `knowledge-graph.ts`, `contracts/knowledge.ts` | Sources, documents, chunks, FTS search, entities and claims; knowledge is scoped by organisation/venture. | Preserve provenance and graph foundations; generalise workspace scope, add explicit file/version abstraction and validate retrieval isolation. |
| Runtime context | `sidon-context.ts` | System prompt explicitly describes a founder/CEO and private AI-operated software-venture organisation; states department and agent execution are not connected. | This is a direct product contradiction to the general-purpose target; replace with authenticated workspace-derived context only after context contract redesign. |
| Request router | `server.ts` | Auth, operations, agents/assignments, procedures, conversations, knowledge, tasks, workspaces, organisations, ventures and scope membership routes. | Good local application boundary, but routes must progressively move from founder-only and organisation/venture assumptions to workspace membership and action-level policy. |

## 3. Detailed mismatches against the proposed model

### 3.1 Workspace and tenant boundary

**Observed:** `PrincipalScope` is exactly `organizationId + ventureId`. Contracts for operations, conversations and knowledge reuse this scope. Task and assignment tables persist both identifiers. Organisation creation seeds a founder-owned organisation and sandbox venture. Workspace creation includes an initial venture.

**Target:** workspace is the primary tenant and data-isolation boundary. A personal workspace must not require a company or venture. Organisation, business profile, team, location and project are contexts/resources within a workspace, not mandatory tenant nesting.

**Recommendation:** introduce a workspace identifier as the new canonical scope in additive migrations and contracts. Build explicit compatibility mapping:
- current founder organisation → initial personal or founder workspace (requires product decision);
- current venture → business/project context only after its actual semantics are confirmed;
- organisation → real-world organisation record, not automatically workspace.
Do not bulk rename current records or change foreign keys until every store, route, UI selector and persisted record has a migration plan.

### 3.2 Identity, membership and actor authority

**Observed:** identity records have actor types `founder | human`; principal actor has the same types. Human identity records, password credential versions, token-digest session records and append-only session/status/credential events are present. The auth bootstrap creates the local founder identity. Scope membership is a separate append-only event log, but it is not a general workspace-membership model. Workspace/organisation/venture creation and membership administration routes call founder-only guards. Agent assignment creation and decision routes are also founder-only. The identity creation route checks the caller's requested scope, but provisions the new identity's initial membership through the local founder authority.

**Target:** users can join multiple personal/organisation workspaces; actor types include human, AI worker, integration and system. Membership is explicit and revocable. AI workers act through constrained principals, not by impersonating the founder.

**Recommendation:** retain user authentication records and introduce workspace membership as a separate domain. Make actor identity an extensible discriminated union; do not simply add string values without revisiting all policy, audit and contract exhaustiveness. Distinguish account identity, actor, principal and delegated authority. Define role and resource-grant semantics before widening founder-only endpoints.

### 3.3 Work, assignment and execution

**Observed:** operations have a broad lifecycle and acceptance criteria. Tasks are minimal queued records. Agent assignments are durable and evented. Agent run contracts and transition guards exist but were not found persisted or routed in the runtime source inspected.

**Target:** goal, plan, project, task, assignment, workflow run and agent run are separate entities.

**Recommendation:**
- Treat `operations` as a candidate work-intake/goal aggregate, not automatically rename it to task.
- Preserve `tasks` as actionable units but define a lifecycle beyond queued and decide whether tasks are children of operations/projects.
- Map assignment store to the proposed Assignment entity.
- Design durable AgentRun persistence, leases, attempt records, idempotency, interruption/recovery and verification evidence as a separate execution workstream.
- Workflow definitions/runs should be modelled separately from agent runs.

### 3.4 Governance and side effects

**Observed:** policy evaluator and stores contain meaningful controls: scope-matched grants, action/tool/environment constraints, risk ceilings, approval payload digests, expiry, budget checks and emergency-stop state. The evaluator combines active grants, an optional approval snapshot, budget availability and emergency-stop state. However, the inspected server route case list contains no policy decision or approval management routes, and `server.ts` does not import the policy store/evaluator in the inspected source. The assignment route enforces a founder actor rather than an integrated per-action policy decision. This finding is limited to the inspected runtime request router; other possible execution entry points still need tracing.

**Target:** all consequential tool side effects are authorised at the execution boundary using current policy, approval, budget and revocation state.

**Recommendation:** do not remove the existing policy engine. First trace all call sites and any other execution entry points, then design a single tool/action broker that performs live policy checks immediately before side effects. Persist decision evidence and link it to actor, workspace, assignment/run, exact payload digest and external invocation. Test denial, expiry, revocation, replay, budget exhaustion and emergency stop.

### 3.5 Knowledge and files

**Observed:** knowledge sources/documents/chunks, full-text search and a graph of entities/claims exist, all using organisation/venture scope. The graph entity types include person, organisation, venture, project, concept, technology, agent, skill and document. The inspected model is not yet a general-purpose file vault with immutable binary versions and reusable file references.

**Target:** Fobbie-like centralised Drive is not assumed here; SIDON's own canonical knowledge/file model needs file metadata, versions, permissions, provenance, derived items and scoped retrieval.

**Recommendation:** preserve the source/document/chunk and claim/graph work. Model binary File and FileVersion separately from parsed KnowledgeItem and SourceReference. Ensure search indexes, embeddings and graph records carry the same workspace scope and deletion/export lifecycle as source files.

### 3.6 Product context and UX assumptions

**Observed:** `sidon-context.ts` explicitly injects founder/CEO, private AI-operated organisation and software venture portfolio assumptions. Conversation targets are central/venture/department/agent.

**Target:** SIDON supports personal, independent professional, small-business and organisation contexts. Users begin with ordinary goals; they should not need to understand departments or agent routing.

**Recommendation:** system context must be assembled from verified account + active workspace + user-selected context + explicit authorisations. Keep specialist/department views as optional organisational abstractions, not universal concepts. A conversation addressed to an agent must not imply an executable agent runtime exists.

## 4. Preserve, generalise, build and investigate

| Disposition | Current area | Next action |
|---|---|---|
| Preserve | SQLite migration discipline and transaction boundaries | Maintain immutable numbered migrations; add backup/restore and migration rehearsal coverage. |
| Preserve | Password hashing, token digest storage, session event history | Review session revocation and device/session lifecycle for multi-device and public service. |
| Preserve + generalise | Organisation/venture membership history | Add workspace membership and compatibility mapping; avoid destructive rename. |
| Preserve + extend | Operation lifecycle and acceptance criteria | Define relation to goal, project and task. |
| Preserve | Agent/skill versioning and lifecycle guards | Add install scope, worker principal and policy-bound execution identity. |
| Preserve + generalise | Assignment persistence and event history | Remove founder-only coupling only after authority model exists. |
| Build | Durable agent-run persistence and runtime orchestration | Run records, attempts, leases, checkpoints, recovery, cancellation, verification and event history. |
| Integrate | Policy/approval/budget/emergency controls | Enforce through one execution broker and every side-effect route. |
| Preserve + generalise | Conversations and knowledge graph | Introduce workspace scope and explicit access-aware retrieval. |
| Build | File and file-version model | Separate binary storage, metadata, versioning, sharing, retention and provenance. |
| Investigate | Public multi-user identity/onboarding | Verify signup, invitation, account recovery, workspace switching, member roles and support access. |
| Investigate | Local vs cloud execution placement | Define device identity, offline semantics, sync conflicts, cloud continuity and mobile background constraints. |

## 5. Proposed additive migration sequence (not approved)

1. **M0 — Baseline and backup:** snapshot representative local databases; enumerate schema, indexes, triggers, foreign keys, records and app versions.
2. **M1 — Workspace identity:** add workspace records and explicit workspace membership/events; do not remove organisation/venture columns.
3. **M2 — Compatibility mapping:** backfill workspace IDs for existing organisation/venture records with deterministic mapping and reconciliation report; handle founder/sandbox explicitly.
4. **M3 — Scope contracts:** add workspace-aware contract versions and dual-read/dual-write adapters behind tests; avoid silently accepting missing scope.
5. **M4 — Resource ownership:** migrate operations, tasks, conversations, knowledge, assignments, policies, budgets and audit records to workspace scope.
6. **M5 — Authorisation:** add role/resource grant evaluation and tenant-isolation tests; route all side effects through a policy broker.
7. **M6 — Execution:** persist agent runs, attempts and leases; implement worker recovery and independent verification.
8. **M7 — Retire legacy scope:** only after telemetry and integrity checks show all reads/writes use canonical workspace IDs; remove old columns in a separately approved migration.

This sequence is a planning hypothesis. The final sequence depends on complete schema and data inspection, app compatibility, backup/restore, and a tested rollback/forward-recovery strategy.

## 6. Required verification work

The following was not performed as part of this source review:
- [ ] Run the full monorepo test suite and record exact commands/results.
- [ ] Run desktop/runtime build and smoke tests.
- [ ] Create a fresh SQLite database and inspect all tables, indexes, triggers and foreign keys.
- [ ] Upgrade a copy of a real prior-version database through all migrations.
- [ ] Test multiple human identities and multiple workspace memberships.
- [ ] Test cross-workspace reads/writes across every store, FTS index and knowledge graph query.
- [ ] Trace all policy engine call sites and all external side-effect paths.
- [ ] Trace bootstrap and identity-provisioning flows, including who can create identities and grant initial memberships.
- [ ] Confirm whether any worker/run execution implementation exists outside the inspected runtime path.
- [ ] Validate backup, restore, deletion, export and retention semantics.

## 7. Exit criteria for reconciliation

This reconciliation is ready for design approval only when:
1. Every persisted table and migration has an owner, scope and lifecycle mapping.
2. Every route and store is classified by authentication, workspace authorisation and policy enforcement.
3. Existing data can be deterministically mapped without loss.
4. Agent-run execution and governance gaps are confirmed by complete call-path tracing.
5. Personal, sole-trader, freelancer, agency, multi-business and organisation cases pass the conceptual model.
6. A migration/rollback strategy is tested against representative databases.

**No production schema or application changes are authorised by this report.**


## 7. Expanded schema, route and CI evidence (2026-12-12)

This section extends the bounded source review using the current `main` tree at commit `696ebacdea4aaa2293f0015ef3bcec6cb6552f85`. It supersedes the earlier statement that the schema inventory and CI execution state had not yet been inspected. It does **not** claim that a local build, test suite, migration rehearsal or security test was run in this session.

### 7.1 Runtime schema inventory

The runtime database initializer currently declares six numbered migrations and applies each missing migration inside a SQLite transaction, advancing `PRAGMA user_version` only after the initializer succeeds. It enables WAL mode and foreign-key enforcement and sets the database file mode to `0600`. It rejects databases whose schema version is newer than the runtime supports. The migration functions call the following initializers:

| Migration | Initializers | Main persisted areas |
|---|---|---|
| 1 | organisation, task, operation, agent registry, procedure registry, policy, control, identity | Organisation/venture scope, tasks, operations, skills/agents, procedures, grants/approvals, budgets/emergency controls, identities/credentials/sessions |
| 2 | conversation store | Conversations and messages |
| 3 | knowledge store | Sources, documents and chunks |
| 4 | knowledge search | SQLite full-text search virtual table and synchronization triggers |
| 5 | knowledge graph | Entities, claims, evidence and claim reviews |
| 6 | agent execution store | Agent assignments and assignment events |

The source declarations cover **44 ordinary tables** across the stores below, plus a full-text-search virtual table. This count is a source-level inventory of the table declarations inspected, not a query against a freshly migrated database.

| Store | Declared ordinary tables |
|---|---|
| Organisation | `organizations`, `ventures`, `scope_membership_events` |
| Identity | `human_identities`, `identity_status_events`, `identity_credentials`, `identity_credential_events`, `auth_login_events`, `auth_sessions`, `auth_session_events` |
| Tasks | `tasks` |
| Operations | `operations`, `operation_transitions`, `operation_events` |
| Agent registry | `skill_versions`, `skill_lifecycle_events`, `skill_evaluations`, `agent_profiles`, `agent_skill_assignments`, `agent_lifecycle_events` |
| Agent assignments | `agent_assignments`, `agent_assignment_events` |
| Policy | `permission_grants`, `permission_grant_events`, `approval_requests`, `approval_events` |
| Controls | `budget_limits`, `budget_reservations`, `budget_reservation_events`, `emergency_control_events` |
| Conversations | `conversations`, `conversation_messages` |
| Knowledge content | `knowledge_sources`, `knowledge_documents`, `knowledge_chunks` |
| Knowledge graph | `knowledge_entities`, `knowledge_claims`, `knowledge_evidence`, `knowledge_claim_reviews` |
| Procedures | `procedure_versions`, `procedure_reviews`, `procedure_publication_requests`, `procedure_publication_events`, `procedure_lifecycle_events` |

The stores also declare lookup indexes, scope/ordering indexes, append-only history triggers, and selected insert/update scope guards. The source review found explicit foreign-key references in these stores, including composite venture/scope relationships and links between documents, chunks, claims and evidence. A runtime `PRAGMA foreign_key_check`, full index/trigger dump, and per-table constraint catalogue remain outstanding; this document must not be read as a completed physical-schema export.

### 7.2 Request-router inventory

The inspected `apps/runtime/src/server.ts` switch contains these operation families:

- **Authentication and identity:** `auth.me`, `auth.logout`, `auth.status`, `auth.bootstrap`, `auth.login`; `identities.create`, `identities.list`, `identities.set-status`, `identities.reset-credential`.
- **Work and operations:** `tasks.create`, `tasks.list`; `operations.create`, `operations.list`, `operations.get`, `operations.history`, `operations.classify`, `operations.transition`.
- **Agents and assignments:** `agents.create`, `agents.list`, `agents.get`, `agents.assignments.create`, `agents.assignments.list`, `agents.assignments.history`, `agents.assignments.decide`.
- **Procedures:** `procedures.create`, `procedures.list`, `procedures.get`, `procedures.history`, `procedures.review`, `procedures.publication-requests`, `procedures.publication-request`, `procedures.publication-decide`, `procedures.transition`.
- **Conversations:** `conversations.create`, `conversations.list`, `conversations.get`, `conversations.messages.list`, `conversations.messages.create`, `conversations.reply`.
- **Knowledge:** `knowledge.documents.create`, `knowledge.sources.list`, `knowledge.search`, `knowledge.entities.create`, `knowledge.entities.list`, `knowledge.claims.create`, `knowledge.claims.list`, `knowledge.claims.review`, `knowledge.graph.get`, `knowledge.documents.list`, `knowledge.documents.get`.
- **Model/provider utilities:** NVIDIA embeddings, reranking, document parsing, vision analysis, content safety, structured prediction, PII detection, scientific analysis and audio enhancement; Ollama status and model listing.
- **Workspace/scope administration:** `workspaces.create`, `organizations.create`, `ventures.create`, `scopes.list`, `scope.membership.set`.
- **Health:** `health.get`.

The router imports and calls the organisation/venture scope access checks in multiple data paths. Workspace, venture and membership administration uses a local-founder-only guard. Agent creation and assignment creation/decision are also founder-gated. Procedure publication has a separate authenticated-human decision path and rejects direct transition to `published` without the publication approval workflow. Operation transitions reject certain successful/terminal targets through the generic route and require a governed workflow or trusted evidence. These are useful local controls, but they are not a general workspace role/permission system.

A focused search of the router found no call to `evaluateStoredPolicyAction` and no general policy/approval/budget decision route. The policy and control stores exist, but the reviewed request router does not demonstrate their enforcement at an external side-effect boundary. Provider utility routes are not equivalent to a permissioned tool broker. This remains a high-priority security design gap; trace any other execution entry points before concluding there are no additional checks elsewhere.

### 7.3 Existing test evidence versus executed CI

The repository contains targeted tests for the database initializer, server protocol/authentication and route behaviour, identity, organisation scope, tasks, operations, agent assignment, policy, controls and knowledge. The database tests assert the current schema version is 6, WAL and foreign keys are enabled, the database file is private, repeated opening is safe, expected tables exist and newer schema versions are rejected. These are **test-source observations**, not a claim that these tests passed in this review.

The `Phase 0 checks` workflow defines two jobs:
- `runtime`: frozen pnpm install, runtime tests and runtime typecheck.
- `desktop`: Tauri desktop build and Rust `cargo check`.

For PR #139 commit `ff8d505751e80374e654223799b32ef49524ea53`, GitHub Actions run `48991742143` reports both jobs as `failure`. The corresponding job records have `runner_id: 0`, empty runner names, no steps, and start/end timestamps within seconds. Therefore **the jobs did not reach their first workflow step**. This is runner/CI infrastructure evidence, not a test or compilation failure. No source-level diagnosis of the runner failure is available from the returned job/check metadata. Do not mark the runtime or desktop build as failed at the code level, and do not mark them as passing. The same signature persists on the updated PR head `5a383de27d7c6d6bc776f464debca839ec5e7056` (run `48992770852`). It also appears on a `main`-branch run for baseline commit `696ebacdea4aaa2293f0015ef3bcec6cb6552f85` (run `48983363050`): both jobs again have no runner and no steps. This strongly indicates a repository/Actions runner provisioning problem rather than a PR-specific source regression; the precise platform-side cause remains unknown.

### 7.4 Verification ledger and next checks

| Check | Evidence now available | Status |
|---|---|---|
| Migration sequence and initializers | Read `database.ts`; six transactional numbered migrations | Source-inspected |
| Store/table declaration inventory | Read the 12 store/registry modules listed above | Source-inspected; not runtime-dumped |
| Router operation inventory | Read complete `server.ts`; enumerated switch cases | Source-inspected |
| Database bootstrap tests | Read `database.test.ts` | Test source inspected; not executed here |
| Runtime server tests | Read `server.test.ts`; 62 declared test cases in that file | Test source inspected; not executed here |
| Runtime CI | Run 48991742143; no runner or steps assigned | Not executed |
| Desktop CI | Same run; no runner or steps assigned | Not executed |
| Physical SQLite schema/foreign-key check | No database opened in this review | Not verified |
| Cross-workspace isolation | Requires test execution and additional adversarial cases | Not verified |
| Policy enforcement at every side effect | No general policy evaluator call found in reviewed router | Gap / further trace required |
| Durable agent-run execution | No runtime run store/route found in inspected runtime tree | Not established |

Next technical checks, in order:
1. Obtain a functioning Actions runner or run the exact workflow commands in a controlled local environment; preserve logs and versions.
2. Execute the database tests, then create a fresh DB and export `sqlite_master`, `PRAGMA table_info`, `PRAGMA foreign_key_list`, `PRAGMA index_list`, `PRAGMA foreign_key_check` and trigger definitions.
3. Run all runtime tests and typecheck, then desktop build and Rust check; record each command independently.
4. Add adversarial tests for cross-scope reads/writes, revoked memberships, identity provisioning authority, stale approvals, approval-payload mismatch, budget exhaustion, emergency stop and provider/tool side effects.
5. Trace every provider call and any future external integration through a single execution boundary before implementing public multi-tenant autonomy.


### 7.5 Policy evaluator and approval implementation trace

A further focused inspection covered `packages/domain/src/policy/engine.ts`, `apps/runtime/src/policy-store.ts`, `apps/runtime/src/control-store.ts`, the policy/control tests and the existing policy-engine specification.

**Verified source behaviour:**
- Permission grants are immutable versions with append-only issue/revoke events. Active grant lookup is constrained by the current organisation/venture and issue/expiry times.
- Grant matching checks subject type/ID, scope (including optional project), action type, tool reference, environment, validity window and risk ceiling. An explicit matching deny takes precedence over allow.
- Class D/E and grant-specific approval requirements are enforced by the pure evaluator. Approval must match operation, scope, project, requester, action type, exact payload digest and policy version. Denied/revoked/expired approvals fail; requester cannot approve their own consequential action.
- A founder direct-confirmation path exists for consequential actions, bound to the exact payload digest.
- Budget limits are versioned; reservation, settlement and release are represented by append-only events. Emergency-stop state is represented by append-only organisation/venture events and checked by the stored evaluator.
- Procedure publication provides a separate, more developed workflow with immutable content/request digests, independent review, separation of duties, expiry and revalidation before publication.
- The policy/control test sources include cases for explicit deny, risk/environment limits, emergency stop, currency mismatch, overspend, grant revocation, self-approval, exact-payload mismatch, expiry and approval revocation. Test source was inspected; tests were not executed in this review.

**Important boundary and open risks:**
- The inspected runtime router does not import or call `evaluateStoredPolicyAction`; it has no general policy-grant, action-approval or budget-management route. Procedure publication is a dedicated governed workflow, not a general-purpose tool broker.
- The policy store's founder-only grant/approval administration matches the current private founder installation, but does not yet implement the public product's workspace administrator, delegated authority, dual-control and support-access model.
- The current action policy scope is organisation/venture/project, not the proposed canonical workspace/resource model.
- A policy allow decision is only a decision result. There is no inspected runtime invocation ledger, transactional outbox, adapter dispatch boundary, lease/attempt recovery or provider-result reconciliation that binds that decision to a real side effect.
- Budget reservation is a store capability, not proof of atomic integration with provider dispatch. The broker must reserve and persist intent before dispatch, recheck revocation and emergency-stop immediately before dispatch, and reconcile unknown provider outcomes without blind retries.
- The current local SQLite stores are not evidence of safe concurrent multi-instance cloud execution.

**Reconciliation conclusion:** retain the policy evaluator, grants, approval and control stores as valuable primitives. Do not expose them as standalone UI toggles and do not add isolated checks to provider routes. Build one broker boundary that consumes these primitives and records a durable, auditable invocation lifecycle. The target design is specified in [Governed execution broker architecture](../security-and-governance/execution-broker-architecture.md) and [SEC-01](../diagrams/drawio/SEC-01-governed-execution-broker.drawio).


### 7.6 Outbound provider and integration boundary

A focused inspection of the provider and integration source files found the following:

| Area | Observed implementation | Classification and boundary |
|---|---|---|
| NVIDIA chat | `nvidia-provider.ts` sends bounded chat-completion requests to a fixed NVIDIA endpoint; validates catalogue model IDs and key shape; caps context/output/response; uses timeout and rejects redirects. | Outbound model inference; not an agent tool invocation or business side effect. |
| NVIDIA specialist APIs | Embeddings, reranking, PII, document parsing, vision/safety, structured prediction and audio enhancement use fixed endpoints and validated request/response shapes. | Outbound model/data processing. Requires data classification, provider disclosure/consent, workspace-safe context and cost/quota governance. |
| Ollama | Local HTTP provider for model status, model listing and chat. | Local inference adapter; its configured endpoint and network trust boundary need explicit deployment review. |
| Native NVIDIA credentials | Linux implementation uses Secret Service via `secret-tool`; the native host passes a stored key to the local runtime for an inference request and does not return it to the renderer. Non-Linux credential operations currently return unsupported. | Provider credential bridge, not a general secret broker. Cross-platform storage, process boundary, runtime capability and rotation still require design. |
| Local voice | `LocalVoiceProviderRegistry` accepts explicitly free local speech providers and does not fall back to hosted/paid speech. | Local capability registry; not durable agent execution. |
| Integration model | Documentation describes API clients, webhooks, MCP-compatible tools, scheduled jobs and event bus patterns. | Design guidance, not proof those integrations or a tool broker are implemented. |

The inspected runtime router exposes provider inference/specialist operations, but the repository paths reviewed do not establish a generic external business-tool adapter catalogue, tool invocation ledger, transactional outbox, durable execution coordinator or unified secret broker. No GitHub, CRM, payment, email, calendar or deployment tool adapter implementation was identified in the inspected runtime provider/tool path inventory; this is bounded to the paths inspected, not a claim that no prototype exists anywhere in the repository.

**Important distinction:** a model-provider HTTP request can transmit user content and incur provider usage cost even though it is not an external business action. It therefore needs an explicit model-data policy, user/provider setting, workspace-safe prompt assembly, cost/quota controls, credential isolation and audit metadata. Do not route raw model prompts through the same approval UX as sending money or contacting a customer, but do not treat inference as risk-free.

The proposed broker architecture is intended for user-authorised tools and external side effects. Model inference remains a separate governed provider gateway, with shared identity, tenant, data-classification, secret and cost controls. The model gateway must never become a general arbitrary-URL fetch primitive.



## 8. Workspace authorization and legacy scope reconciliation

A targeted follow-up inspection of `apps/runtime/src/organization-store.ts` and `apps/runtime/src/principal.ts` confirms the workspace mismatch described above:

- The runtime stores `organizations`, `ventures` and append-only `scope_membership_events`. The membership subject is an actor ID and the scope is organization plus optional venture.
- Initialization seeds a `founder` organization and `sandbox` venture, then grants `founder:local` organization-level membership.
- `assertOrganizationAccess` and `assertScopeAccess` check active organization/venture records and latest membership-event state. Venture-level revocation overrides inherited organization membership.
- `resolveDefaultScope` scans active ventures, prefers the `sandbox` venture, and returns the first accessible scope.
- `createRuntimePrincipal` resolves that default scope during principal construction. Its actor union is `founder | human`.
- Organisation, venture and scope-membership administration require the local founder actor. `createWorkspaceWithVenture` creates an organization and an initial venture together.

These are useful current-state foundations: append-only membership history, explicit active-state checks, transactional creation and an identifiable compatibility scope. They are not equivalent to public workspace membership, per-resource permissions, role bindings, service-principal delegation, explicit cross-workspace sharing or platform support access.

**Security implication:** a default scope may be a user-interface convenience, but must not authorize protected data access. A public request must resolve an explicit workspace and validate current membership and resource ownership server-side. A client-supplied workspace ID is only a selector. Do not migrate ambiguous records by guessing.

See [Workspace authorization architecture](../security-and-governance/workspace-authorization.md) and [SEC-03](../diagrams/drawio/SEC-03-workspace-authorization-model.drawio). The specification is proposed; no schema, route or runtime authorization code was changed.
