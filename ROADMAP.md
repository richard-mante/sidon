# SIDON Roadmap

This roadmap reflects the accepted founder-first, software-first direction. Dates and technology selections remain provisional. The first release is a private Linux desktop product with a background-capable runtime; closing the desktop detaches the UI and does not stop explicitly enabled work. SaaS is a later, conditional stage.

See the [Project-Wide Implementation Blueprint](planning/implementation/PROJECT-BLUEPRINT.md) for the founder-confirmed pilot, runtime lifecycle, autonomy model, dependency order and phased delivery plan.

## Phase 0 — Product definition and governance

- [x] Define founder-first private platform and deferred SaaS direction.
- [x] Define initial software and technical operations scope.
- [x] Explicitly exclude human employee management.
- [x] Establish controlled autonomy and founder approval for consequential actions.
- [x] Establish organization → ventures → projects domain direction.
- [x] Establish continuous learning and controlled self-improvement.
- [x] Establish Evolution Engine direction, including isolated rebuilding and rollback.
- [x] Establish Linux-first desktop, hybrid deployment and Android-first companion direction.
- [ ] Select first real software venture/pilot workflow.
- [ ] Define numeric budget, approval and evaluation thresholds.
- [ ] Complete technology spikes and record accepted stack decisions.

## New foundational work — Operating Framework and Agent Capability System

Before broad agent execution, establish the operational control plane and the capability/learning model. These are foundational cross-cutting systems, not optional later UI features.

- Operating Framework: durable operation contract, risk-adaptive lifecycle/state machine, versioned SOP registry, workflow definitions, policy/approval hooks, separation of duties, QA/evidence, exception/recovery, audit and performance reporting.
- Agent Capability System: agent profiles, versioned skill registry, scoped knowledge, procedure/tool references, separate permission grants, experience capture, domain-specific evaluation, controlled promotion and rollback.
- Build as a modular monolith first. Keep registries as logical modules with explicit contracts; do not prematurely split into services.
- No agent/model integration before the runtime and these enforcement boundaries are reliable.

## Foundational workstream — Knowledge Universe

Knowledge Universe is an accepted first-class product capability. It combines an Obsidian-compatible Markdown source vault, canonical provenance-aware knowledge records, an explicit evidence-backed graph, replaceable semantic indexes and an interactive desktop/mobile exploration experience. The graph is a view of real authorized records, not decorative or fabricated data.

- Establish stable source/document/chunk/entity/relationship/evidence/provenance contracts and organization/venture/project scope.
- Build source ingestion, normalization, deduplication, extraction, entity resolution, review, versioning and correction history.
- Implement exact/full-text search and graph traversal before selecting a vector backend.
- Benchmark local and optional remote embeddings/vector stores on representative tasks and Zorin OS hardware; keep embeddings rebuildable and non-canonical.
- Integrate scoped retrieval with the agent harness, recording source references used by each run.
- Build the polished interactive Knowledge Universe graph only after canonical records, provenance and scope-safe graph queries exist; provide focused mobile exploration over the same APIs.
- Treat all ingested material as untrusted; preserve licensing and prevent cross-venture leakage.

**Exit:** every visible graph relationship resolves to authorized persisted evidence; agents can retrieve scoped context with source references; indexes can be rebuilt; corrections and provenance remain auditable.

## Foundational workstream — Operations Universe

Operations Universe is an accepted first-class operational observability capability. It provides an event-derived graph and timeline showing how authorized work moves across SIDON's AI-agent departments, agents, workflows and ventures. It is a projection over canonical operational state, not a separate tracker or simulated activity feed.

- Define functional departments, agent assignments, explicit handoffs, dependencies and versioned operational event contracts.
- Extend the Operating Framework into durable workflow orchestration with parallel branches, leases, checkpoints, idempotency, retries, cancellation and recovery.
- Add transactional outbox and replayable event cursors so operational state and its event history cannot silently diverge.
- Derive department states (working, waiting, blocked, idle, error) from persisted assignments and workflow events; expose freshness and explain each status.
- Build scope-safe graph, department summary, timeline, as-of-time replay, handoff, dependency, bottleneck and metric queries.
- Build full desktop graph/timeline and focused mobile operational exploration over the same authorized APIs.
- Link operations to Knowledge Universe sources, concepts, skills, SOPs and evidence using stable references; keep operational state distinct from knowledge claims.
- Preserve organization/venture/project isolation; department routing and handoffs never grant permissions or widen scope.
- Do not add a graph database, event broker or streaming infrastructure until measured requirements justify them.

**Exit:** every visible node, edge, status and metric resolves to authorized canonical records/events; historical playback reconstructs state without re-running side effects; clients can resume event streams; parallel work, handoffs, blockers, approvals and recovery are accurately represented.

## Phase 1 — Private desktop and runtime foundation

- Tauri 2 desktop-shell spike and accepted decision.
- Portable SIDON Core separated from UI and OS APIs.
- Supervised local runtime with authenticated IPC and health checks.
- Durable local persistence, migrations, backup and recovery.
- Agent harness, task contracts, tool broker, policy engine and audit.
- Local model gateway and optional remote adapters.
- Sandboxed execution and untrusted-content handling.
- Basic observability for traces, errors, model usage, latency and cost.

**Exit:** desktop app reliably runs a bounded agent task, persists trace and artifacts, survives restart, enforces scope and approval, and supports defined offline work.

## Phase 2 — Founder command centre and organization foundation

- Founder organization and multiple independent software ventures.
- Venture/project/task/workflow/agent/artifact/evidence domain model.
- Organization and venture data isolation.
- Agent registry, skill registry, tool registry and workflow engine.
- Approval inbox, budget controls and emergency stop.
- Runtime health, task activity, agent traces, approvals and usage UI.
- Backup, export and recovery workflows.

**Exit:** founder can create ventures, delegate bounded work, inspect evidence, approve consequential actions and recover workflows after restart.

## Phase 3 — First useful software workflow

- Choose one actual software venture and an end-to-end workflow.
- Research and requirements capture.
- Product planning and architecture.
- Engineering workspace and code execution sandbox.
- Tests, review, security checks and preview deployment.
- Release approval, monitoring and operational feedback.

**Exit:** SIDON produces and operates a useful software deliverable in a real workflow with measurable quality and owner acceptance.

## Phase 4 — Android companion and voice

- Secure Android connection to the same runtime.
- Shared tasks, conversations, notifications and approvals.
- Push-to-talk and natural in-app voice.
- Interruption, transcript visibility and clear queued/offline states.
- Wake-word exploration only after reliability and privacy requirements pass.

**Exit:** owner can inspect and control permitted workflows securely from Android without creating a second independent runtime or bypassing approvals.

## Phase 5 — Research and opportunity intelligence

- Continuous software opportunity and technical research.
- Source capture, provenance, recency and evidence grading.
- Customer problem, competitor and market analysis.
- Independent adversarial review and boardroom synthesis.
- Validation planning and consent-aware evidence capture.
- Proceed/revise/hold/reject recommendations.

**Exit:** opportunity dossiers are traceable to evidence and are not labeled validated based only on agent opinions.

## Phase 6 — Product creation and technical operations

- Product strategy, UX, architecture and delivery plans.
- Frontend, backend, mobile, API and infrastructure workflows.
- QA, accessibility, security, performance and release checks.
- Deployment, monitoring, support, analytics and maintenance.
- Technical systems and automation for problems across different sectors.
- Escalation for physical-world, legal, regulated and professional tasks.

**Exit:** multiple software products can be built and operated with clear boundaries, quality gates and measurable outcomes.

## Phase 7 — Portfolio and financial intelligence

- Venture budgets, revenue, expenses, forecasts and usage.
- Infrastructure/model cost allocation and unit economics.
- Portfolio reporting, risk and capacity analysis.
- Approval-bound purchases and financial commitments.
- Transparent actuals versus estimates and forecasts.

**Exit:** founder can understand venture and portfolio performance without mixing private records or bypassing approvals.

## Phase 8 — Continuous intelligence and Evolution Engine

- Continuous learning resource discovery.
- Gap detection based on real performance and upcoming work.
- Versioned memory, skills, prompts, model profiles and evaluation suites.
- Self-observation, diagnostics and improvement proposals.
- Isolated code and architecture experiments.
- Benchmarking, staged promotion, monitoring and rollback.
- Rebuild/migration workflows for components where redesign is justified.

**Exit:** SIDON demonstrates repeatable improvement against recorded baselines while preserving policy, data, security and recovery guarantees.

## Phase 9 — Private platform hardening

- Real-world operational history across multiple workflows and ventures.
- Reliability, security, usability and cost baselines.
- Failure and recovery exercises.
- Documentation, support runbooks and data lifecycle controls.
- Independent review of critical security boundaries.
- Product readiness evidence register.

**Exit:** private SIDON is demonstrably useful, stable, secure and maintainable.

## Phase 10 — Conditional SaaS preparation

- Tenant model and isolation design.
- Organization configuration, users, roles and customer-owned agents.
- Tenant-scoped integrations, knowledge, workflows and budgets.
- Usage metering, entitlements, subscription and billing.
- Provisioning, suspension, export, deletion and retention.
- Support operations, incident response and service objectives.
- Design-partner pilot and independent tenant-isolation assessment.

**Exit:** readiness standard passes and founder explicitly approves a commercial pilot. No automatic public launch.

## Long-term exploration — SIDON OS

- Evolve the local runtime into a stable supervised platform service.
- Integrate approved applications, devices, models and system services.
- Evaluate a Linux distribution or desktop environment with SIDON pre-integrated.
- Recovery, signed updates, hardware-aware scheduling and system-wide permissions.

This remains long-term exploration. Prove the product and runtime first.
