# SIDON Implementation Plan

**Product baseline:** founder-first private platform · immersive graph-driven portfolio and venture environments · conversation-first interaction · software-first scope · agent-only workforce · controlled autonomy · hybrid execution · Linux-first desktop · Android companion later · continuous learning and evolution · SaaS deferred.

This plan prioritizes demonstrable end-to-end capabilities. Do not build broad feature surfaces before the runtime, agent boundaries, data model and first real workflow are reliable.

**Project-wide sequencing and founder decisions:** [Project-Wide Implementation Blueprint](PROJECT-BLUEPRINT.md). This blueprint governs phase ordering; the workstream specifications below remain the detailed requirements for each capability. [Founder Experience Architecture](../../docs/product/experience-architecture.md) and [ADR 0017](../../docs/decisions/0017-founder-experience-and-conversational-interaction.md) govern the primary interaction model and product experience.

**Baseline status (2026-12-07):** the original Phase 0 technical spike has been extended by substantial product and inference vertical slices. Portfolio, the conversation-first Jarvis home, Base UI + Animate UI desktop primitives, persistent venture-scoped conversations, local Ollama inference, consent-gated NVIDIA chat, 15 specialist NVIDIA adapters and the first local Knowledge Universe source/document/chunk ingestion slice are merged. NVIDIA BNR is integrated over NVCF gRPC but is not yet wired to voice capture. The current NVIDIA catalogue records seven verified specialist endpoints that are not yet integrated. See [current project state](../../docs/continuity/current-state.md) for exact scope and limitations.

**Verification status:** the latest inspected push workflow for main commit 66d9c0395a829e8a97f4baaf85b5403fe8aa60e2 (run #618) is reported failed, with no job steps or downloadable logs; no current local Zorin verification is confirmed. Do not treat merged code or authored tests as proof of a passing baseline. The next work is founder-machine verification, completion of the Knowledge Universe vault/search/retrieval slice, and a real push-to-talk voice pipeline, while preserving governance gates before any agent side effects.


## Foundational workstream A — Operating Framework

### Deliverables
- Universal operation contract and durable operation registry.
- Risk-adaptive lifecycle/state machine with validated transitions.
- Versioned SOP/procedure registry and publication governance.
- Workflow definitions, dependencies, checkpoints, retries and recovery.
- Separation of duties, policy/approval integration and exact-payload authorization.
- QA/evidence contracts, exception management and append-only audit.
- Performance reporting and controlled procedure improvement.

### Acceptance
- Every meaningful operation has scope, objective, risk, procedure/version, acceptance criteria and outcome.
- Illegal transitions and missing prerequisites are rejected by the domain service.
- Required approvals cannot be bypassed by agents or UI.
- Completion requires evidence appropriate to risk.
- Exceptions, partial completion and recovery remain visible and auditable.

## Foundational workstream B — Agent Capability, Skills and Learning

### Deliverables
- Agent capability profiles and lifecycle.
- Versioned core/shared, specialist and advanced skill registry.
- Explicit separation of skills, knowledge, procedures, tools and permissions.
- Skill assignment/compatibility checks and pinned versions per run.
- Provenance-aware knowledge and experience capture.
- Domain-specific evaluation benchmarks and learning-gap detection.
- Candidate skill/procedure/knowledge improvements with review, approval, staged promotion and rollback.
- Curated cross-agent learning with venture isolation and provenance/licensing checks.
- Controlled proposal/activation of new specialist agents.

### Acceptance
- Skills never grant permissions; tool calls are independently authorized.
- Each run records the exact skill/procedure versions used.
- Agents cannot self-publish production skills or alter approved SOPs/policies.
- Candidate improvements pass regression/safety evaluation and required review.
- Shared learning cannot leak venture-private data.
- Improvement is measured against a baseline and reversible.

## Foundational workstream C — Knowledge Universe

Knowledge Universe is the provenance-aware knowledge system and interactive graph experience. It is distinct from both the agent harness and a vector database.

### Deliverables
- Obsidian-compatible Markdown source vault with stable IDs, source metadata and import/export.
- Canonical source, document, chunk, entity, concept, relationship, claim, evidence and provenance contracts.
- Explicit graph edges with supporting evidence, confidence, verification status, actor, timestamps, version and organization/venture/project scope.
- Idempotent ingestion, parsing, normalization, deduplication, extraction, entity resolution, review and correction history.
- Exact/full-text search and graph traversal; replaceable semantic/vector indexes selected after representative benchmarks.
- Scope-safe retrieval APIs for exact, semantic and graph-neighborhood search.
- Agent-harness context integration with source references persisted on each run.
- Interactive desktop graph with filtering, neighborhood navigation, evidence inspection and source opening; responsive mobile exploration over the same APIs.
- Learning activity views backed by actual ingestion, review, retrieval and evaluation events.

### Acceptance
- No production graph nodes or edges are fabricated for visual effect.
- Every displayed node and relationship resolves to authorized canonical records and evidence.
- Cross-venture search and graph traversal are denied by default and tested at the runtime/data layer.
- Original source, license, provenance, corrections and superseded claims remain inspectable.
- Embeddings are derived, versioned and rebuildable; vector storage is not the source of truth.
- Ingested content is treated as untrusted and cannot change policy, invoke tools or grant permissions.
- Agent runs record which scoped source references informed their outputs.
- Desktop and mobile use the same underlying knowledge APIs and authorization model.

### Implementation order
1. Contracts, vault format and provenance.
2. Canonical records, graph persistence, full-text search and traversal.
3. Retrieval evaluation and vector-backend benchmark.
4. Ingestion/review pipeline and experience capture.
5. Knowledge Universe graph interface.
6. Agent-harness integration and end-to-end evaluation.

Do not introduce a dedicated graph database, Qdrant, Redis or other always-on service until measured requirements justify it. Obsidian is an optional compatible viewer/editor, not a runtime dependency.

## Workstream 0 — Product definition and governance

### Deliverables
- Select the first real software venture and pilot workflow.
- Define founder-reserved decisions and approval matrix.
- Define action-risk classes, prohibited actions and escalation rules.
- Define organization, venture, project, agent and workflow boundaries.
- Define budget, concurrency, model and external-service limits.
- Explicitly document that SIDON manages agents and software systems, not people.
- Define supported technical work and human/professional escalation boundaries.

### Acceptance
- Every action has a policy classification.
- Every run has an organization, venture, project, budget and permission scope.
- Agents cannot change their own authority.
- The founder can understand why an action is allowed, blocked or awaiting approval.

## Workstream 1 — Linux desktop shell

### Deliverables
- Tauri 2 proof of concept with React/TypeScript UI.
- Linux packaging and install/uninstall path.
- Window lifecycle, menus, notifications, keyboard navigation and accessibility baseline.
- Secure frontend-to-native command boundary.
- Settings, diagnostics and version information.

### Acceptance
- App installs and launches on the agreed Linux test distributions.
- UI cannot invoke native capabilities that are not explicitly granted.
- Long-running agent work does not block the interface.
- Diagnostics do not leak secrets.

## Workstream 2 — Local runtime and supervision

### Deliverables
- Separately supervised SIDON runtime process.
- Authenticated local IPC with version negotiation.
- Health checks, restart, cancellation and graceful shutdown.
- Durable task queue, workflow checkpoints and idempotency.
- Runtime/app compatibility handshake.
- Structured logs, trace IDs and recovery behavior.

### Acceptance
- Runtime restart does not lose committed task state.
- UI reconnects after runtime restart.
- Unauthorized local clients cannot issue commands.
- Jobs do not depend on the UI window remaining open.

## Workstream 3 — Organization, venture and project data

### Deliverables
- Domain model for founder organization, ventures, projects, agents, runs, tasks, workflows, artifacts, evidence, decisions, approvals, integrations, credential references, budgets, usage and audit events.
- SQLite schema and versioned migrations.
- Organization/venture-scoped repositories and authorization enforcement.
- Venture-specific objectives, agent assignments, workflows and reports.
- Explicit shared-service grants and cost attribution.
- Backup, restore, export, integrity checks and encryption design.

### Acceptance
- Founder can manage multiple independent software ventures.
- Each venture has separate agents, memory, integrations, budgets and records.
- Cross-venture reads and writes are denied by default and tested.
- Shared service access is scoped, attributable and auditable.
- Archive/delete behavior follows explicit retention and export rules.

## Workstream 4 — Policy, approvals and audit

### Deliverables
- Policy decision point outside the model.
- Action risk classification and tool allowlists.
- Approval requests, expiry, denial and revocation.
- Budget and quota enforcement before side effects.
- Append-only audit trail for consequential actions.
- Emergency pause, revoke and stop-all controls.
- Exact-payload approval binding.

### Acceptance
- Agent cannot elevate its own permissions.
- Denied or unapproved actions cannot execute through the broker.
- Payload changes invalidate prior approval.
- Pause/cancel prevents eligible future side effects.
- Production, external and financial actions cannot bypass policy.

## Workstream 5 — Agent harness and model gateway

### Deliverables
- Versioned agent definitions and typed task contracts.
- Context assembly with organization/venture-scoped retrieval.
- Local and remote model adapters.
- Policy-aware model router and fallback.
- Tool broker with scoped credentials.
- Output validation, artifact persistence and usage accounting.
- Sandboxed code execution and untrusted-content isolation.

### Acceptance
- Agent completes a bounded task and returns validated output.
- Every run records model, prompt, skill, context references, tool calls, duration, usage and result.
- Remote calls are blocked when data policy prohibits them.
- Failures, retries, timeouts and cancellation have explicit outcomes.

## Workstream 6 — Agent workforce and orchestration

### Deliverables
- Operations Manager coordinator.
- Agent registry and role/capability definitions.
- Functional specialist agents for research, product, design, engineering, QA, security, operations and finance.
- Task handoffs, dependencies, event routing and workflow checkpoints.
- Agent budgets, concurrency and escalation.
- No human employee-management features.

### Acceptance
- Agents collaborate through durable tasks and typed artifacts.
- No unbounded agent spawning or implicit privilege escalation.
- Every assignment has a scope and acceptance criteria.
- Human participation is requested only for approval, research, professional judgment or work requiring a person.

## Workstream 7 — First real software workflow

### Deliverables
- Select a pilot venture and product workflow.
- Research/problem dossier and evidence capture.
- Product requirements and architecture artifacts.
- Isolated engineering workspace and repository integration.
- Build/test/review/security workflow.
- Preview environment and release approval.
- Monitoring and feedback loop.

### Acceptance
- A real deliverable is accepted by the founder against written criteria.
- Code changes are traceable to tasks and agent runs.
- Tests and security checks are recorded.
- Production side effects require authorization.
- Failures and rework are measurable.

## Workstream 8 — Intelligence and continuous learning

### Deliverables
- Experience store with provenance.
- Curated organization and venture memory.
- Versioned skills and procedure library.
- Learning gap detection.
- Research resource discovery across lawful sources.
- Free/paid resource comparisons and purchase approval requests.
- Model profiles, evaluations and routing benchmarks.
- Offline candidate evaluation and rollback.

### Acceptance
- New knowledge is not trusted merely because an agent asserts it.
- Skill changes pass regression tests.
- Paid resources require founder approval.
- Learning impact is measured against a baseline.
- Private data is not used for training without explicit authorization and rights.

## Workstream 9 — Evolution Engine

### Deliverables
- Runtime self-observation and health/performance dashboards.
- Failure clustering and root-cause proposals.
- Research and architecture alternative dossiers.
- Isolated branches/sandboxes for component improvements.
- Benchmark harness for quality, reliability, security, latency and cost.
- Versioned release candidates and staged rollout.
- Migration, backup and rollback automation.
- Protected foundation policy for identity, permissions, audit and tenant isolation.

### Acceptance
- Every proposed change links to observed evidence and baseline.
- Experiments do not mutate production data or policy.
- Candidate changes pass relevant evaluations before promotion.
- Security-critical changes require authorized human review.
- Rollback is tested.
- Rebuilds preserve data, audit, scope and recovery guarantees.

## Workstream 10 — Android and voice

### Deliverables
- Secure Android companion to the same runtime.
- Device registration, revocation and short-lived credentials.
- Task status, notifications, approvals and deep links.
- Push-to-talk and in-app voice with interruption and transcripts.
- Explicit queued/offline state.
- Optional wake-word research only after privacy and reliability review.

### Acceptance
- Mobile cannot bypass desktop policy or access arbitrary shell capabilities.
- Voice is not an approval factor.
- Offline commands are clearly queued and not represented as executed.
- Device revocation invalidates access.

## Workstream 11 — Portfolio finance and reporting

### Deliverables
- Venture budgets, expenses, revenue, forecasts and cost attribution.
- Model and infrastructure usage allocation.
- Portfolio health, resource capacity and risk reports.
- Actual/estimate/forecast provenance.
- Approval-bound purchase and payment requests.

### Acceptance
- Records are scoped to the correct venture.
- Portfolio views expose only authorized data.
- No agent can move funds or make financial commitments without approval.
- Reports disclose missing data and assumptions.

## Workstream 12 — Private readiness and SaaS transition research

### Deliverables
- Operational history and reliability baseline.
- Threat model and independent security review.
- Recovery, export, deletion and incident exercises.
- SaaS tenant-isolation design and threat model.
- Entitlement, metering and subscription design.
- Product readiness evidence register.

### Acceptance
- Private product readiness is demonstrated before commercial preparation.
- Tenant isolation is tested across storage, search, queues, logs, backups and execution.
- No public SaaS launch until readiness gates pass and founder approves.
