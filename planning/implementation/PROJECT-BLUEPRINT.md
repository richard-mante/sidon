# SIDON Project-Wide Implementation Blueprint

**Status:** Founder decisions incorporated; project-wide plan baseline  
**Date:** 2026-12-07  
**Scope:** Private, founder-controlled SIDON platform through a proven real-world software venture workflow. This is a planning document, not evidence that the described capabilities are implemented.

## 1. Executive direction

SIDON is a private, AI-powered operating environment for building and operating a portfolio of software ventures. The founder opens SIDON into an immersive portfolio, enters a venture's own environment, explores its intelligence, Operations Universe and Knowledge Universe, and communicates naturally with SIDON Central, departments and agents. It coordinates agents, skills, procedures, workflows, tools, knowledge and software systems. It does not manage human employees.

The primary experience is immersive, graph-driven and conversational; conventional lists, tables, settings and forms are supporting tools. Conversation is the default interaction for intent. SIDON asks concise follow-up questions and presents contextual structured inputs only when needed. Conversational requests become scoped, durable operations and never bypass authorization or approval.

The implementation strategy is to connect a beautiful founder experience to a dependable technical backbone through end-to-end vertical slices. Do not postpone the product experience until after all backend systems are complete, and do not build a decorative shell disconnected from real domain/runtime behavior. Keep the system modular and replaceable without prematurely splitting it into microservices. The authoritative experience specification is docs/product/experience-architecture.md; ADR 0017 records the founder decision.

The repository's existing Operating Framework, agent/skill governance, identity, policy, budgets, venture isolation, Knowledge Universe and Operations Universe decisions are foundations to consolidate—not reasons to start parallel systems. The founder-confirmed product north star is [SIDON Organization Operating Model](../../docs/product/organization-operating-model.md); it governs the target organization experience and supersedes interpretations of SIDON as disconnected modules or a chatbot with add-on pages.

## 2. Founder-confirmed decisions

| Decision | Accepted direction | Implementation consequence |
|---|---|---|
| First pilot | **An existing venture** | Inventory existing ventures and choose the best suitable pilot workflow during pilot preparation. Do not create a synthetic venture or assume which existing venture wins. |
| Runtime lifecycle | **Background-capable runtime** | Runtime work must be able to continue independently of the desktop window. Design a supervised, user-scoped background runtime and authenticated client reconnection. |
| Initial autonomy | **Approval-based controlled autonomy** | Low-risk, explicitly permitted work may run automatically. Consequential actions require founder approval before execution. |
| Desktop closing behavior | **Background work may continue** | Closing the window must not terminate explicitly enabled work. The founder must be able to inspect, pause, stop and reconnect to it. |

### Runtime lifecycle interpretation

- The runtime is a separately supervised process/service, not a child whose lifetime is inherently tied to the desktop window.
- Background operation is user-scoped and least-privilege; it must not require a root daemon.
- The desktop is a client/control surface. Closing the UI detaches it; it does not cancel work.
- Work is durable and recoverable: queued, running, waiting-for-approval, blocked, failed, completed and cancelled states survive client closure and runtime restart as appropriate.
- The founder can explicitly pause, resume, cancel or stop the runtime. A stop request must checkpoint or safely interrupt work before shutdown.
- A user-level service manager (for example, systemd --user on Linux) is a candidate to evaluate, not a technology decision already accepted.
- Start-on-login, unattended execution after reboot, notifications while the window is closed, and behavior on OS logout/shutdown require explicit product/security design. Do not infer consent to unattended startup from the background decision.
- Runtime IPC remains authenticated, versioned and capability-scoped. A reconnecting desktop receives only the scopes and actions authorized for its authenticated session.
- Closing the desktop never weakens policy, approval, budget, audit, venture isolation or emergency-stop enforcement.

### Initial autonomy interpretation

- The policy engine—not an LLM, agent prompt, UI toggle or department assignment—decides whether an action is permitted.
- Automatic work is limited to low-risk actions with explicit scope, tool grant, budget and data policy.
- Consequential external communications, purchases/spending, financial commitments, public publishing, production deployment/data mutation, credential/access/security changes and trusted production promotion require a valid founder approval bound to the exact action, payload, scope and policy version.
- Approval must be obtained before the side effect. A changed payload invalidates approval.
- Background execution may wait durably for approval; it must never treat an unavailable founder or closed window as approval.
- Emergency stop, revocation, expiry, budget exhaustion and policy changes are rechecked immediately before side effects.

## Reoriented implementation priority — 2026-12-08

The clarified vision changes immediate delivery order, not security/architecture invariants. Reconcile existing code/schema/routes first, then connect one real assignment end to end. Sequence: truthful baseline and implementation map → canonical organization/department/agent/assignment/run relationships → governed execution slice → scoped Knowledge retrieval → read-only repository onboarding → controlled opportunity discovery/feasibility → unified living organization UI. See the organization operating model for requirements and acceptance. Preserve working foundations; avoid a large-bang rewrite and duplicate domain models.

## 3. Product and architecture invariants

1. Founder-first, private-by-default; SaaS remains conditional on real-world proof and readiness.
2. Software-first, agent-only workforce. SIDON manages AI agents and software systems, not people.
3. Independent ventures have isolated data, memory, credentials, budgets, workflows and operational records by default.
4. Runtime authorization is authoritative; UI visibility, skills, knowledge and routing do not grant permissions.
5. Skills, knowledge, procedures, tools, permissions and experience remain distinct concepts.
6. Consequential actions require human approval and immutable audit evidence.
7. Operations Universe is derived from canonical workflow records and durable events; it is not a duplicate task tracker.
8. Knowledge Universe is provenance-aware and evidence-backed; Markdown is portable source material, not the only canonical data model. Vector indexes are replaceable and rebuildable.
9. Keep SQLite as the current local persistence baseline. Docker Compose is optional for supporting development services; desktop, Rust host and Node runtime remain native on Zorin OS.
10. Prefer a modular monolith with clear package/domain boundaries. Add graph databases, brokers, Redis, hosted infrastructure or other services only when measured requirements justify them.
11. Desktop and future Android clients use the same authorized runtime contracts. Android is a companion, not a second independent brain/runtime.
12. Learning and self-improvement are versioned, evaluated, approved where required, reversible and unable to silently rewrite trusted policy.
13. The founder experience is immersive, graph-driven and conversational; graphs visualize canonical records and never simulate activity.
14. Conversation is the default interaction, contextual inputs collect structured values, and full forms are reserved for genuinely form-shaped work. Conversation never grants authority.
15. Portfolio, venture, department and agent contexts are explicit scopes for navigation, conversation and operations.

## 4. Implementation method

Every feature follows the same controlled lifecycle:

1. **Discover:** inspect existing code, docs, decisions, dependencies, open PRs and current test evidence.
2. **Specify:** define the user outcome, domain contract, trust boundary, failure states and measurable acceptance criteria.
3. **Plan:** identify dependencies, data migrations, API/runtime/UI surfaces, risks and rollback.
4. **Authorize:** classify risk and identify any founder-reserved decision or approval.
5. **Implement a vertical slice:** contracts → domain rules → persistence → runtime API → desktop UI → tests/docs. Do not build a disconnected UI mock and call it complete.
6. **Verify independently:** review the actual diff, run relevant tests/builds/security checks, test failure/recovery paths and distinguish executed checks from authored tests.
7. **Review and merge:** open a focused PR, inspect the diff and CI evidence, resolve findings, merge only when acceptance gates pass.
8. **Operate and learn:** observe real use, capture evidence, update procedures/skills only through their governance lifecycle.
9. **Maintain continuity:** update ADRs, roadmap, implementation status, changelog and dated session log.

A phase can contain several vertical slices. A slice is not complete merely because its UI exists or its domain types compile.

## 5. Project-wide phases

### Phase 0 — Repository, environment and baseline verification

- Reconcile the current-state handoff with merged PRs and current `main`; verify PR #36 (Operations Universe) and PR #37 (Tauri icon) are reflected accurately.
- Have the founder pull latest `main` on Zorin OS without discarding local changes; verify the branded icon fix and resolve remaining native build prerequisites.
- Run install, typecheck, unit/integration tests, Rust checks, desktop build and runtime launch/restart checks on the target machine.
- Re-check GitHub Actions; separate runner-allocation failures from source/test failures.
- Inventory architecture and code hotspots (notably desktop app composition and runtime server integration) before refactoring.
- Record startup time, idle memory, task round-trip, restart recovery and baseline resource use on the founder's 12 GB RAM Zorin environment.

**Exit:** verified baseline report with pass/fail/blocked/not-run status; documentation matches merged work; founder-machine blockers are understood. Do not declare Phase 0 passed until real checks run.

### Phase 1 — Engineering foundation and modularization

- Define package boundaries for contracts, domain services, persistence, runtime application services, IPC, desktop features and platform adapters.
- Decompose the desktop application and runtime server by domain/feature without unnecessary behavior changes.
- Standardize versioned SQLite migrations, transaction boundaries, repository interfaces, structured errors/logging, correlation IDs and configuration validation.
- Establish test layers: pure domain, persistence integration, runtime/IPC integration, Rust host integration, UI behavior and end-to-end recovery.
- Document compatibility/version negotiation between desktop and background runtime.
- Preserve native-first architecture and optional Compose support.

**Exit:** domain rules are testable without UI/process dependencies; runtime APIs are narrow and typed; migrations and restart behavior are deterministic and tested.

### Phase 2 — Identity, security and governance control plane

- Complete MFA, founder credential recovery, OS keychain integration, device/session administration and fine-grained reviewer/approver grants.
- Expose founder-facing agent/skill registry, permission grants, approval inbox, audit history, budgets, emergency stop and diagnostics.
- Define the tool-broker contract and integration points for policy re-evaluation, atomic budget reservation, emergency-stop checks, exact-payload approval validation, side-effect execution and settlement/release. Implement and enable the broker only after durable runtime/workflow foundations are ready.
- Add scope-aware append-only audit and transactional outbox coverage across identity, operations, procedures, approvals, budgets and policy changes.
- Define retention, encryption, backup/restore and credential lifecycle.

**Exit:** every future side effect has authenticated actor/scope, policy decision, budget reservation, required approval, audit record and recoverable outcome. No agent/model side effects before this gate passes.

### Phase 3 — Background runtime and durable operating framework

- Evolve runtime supervision from desktop-window ownership to a user-scoped, background-capable lifecycle.
- Define start/stop/restart/health/attach/detach/pause/resume semantics and secure desktop reconnection.
- Implement durable workflow definitions, dependency graphs, parallel branches, leases, checkpoints, idempotency, retries, cancellation, approval waits and crash recovery.
- Define graceful OS shutdown/logout behavior, runtime upgrade compatibility and stale-client recovery.
- Evaluate a user service manager on Linux; do not add a root daemon or Docker dependency for the core runtime.
- Implement the transactional outbox and replayable event cursor required by Operations Universe.
- Ensure desktop close detaches without implicitly stopping explicitly enabled work; provide visible background status and controls on reconnect.

**Exit:** work survives desktop closure and runtime restart without losing committed state or duplicating side effects. Founder can inspect/control work after reconnect. Approval waits, pause/stop, emergency stop and recovery are verified. No unattended start-on-login/reboot without a separate explicit decision.

### Phase 4 — Model Hub and conversational intelligence foundation

- Define provider-neutral inference contracts, model registry, capability taxonomy and secure credential references.
- Implement Ollama discovery/local inference and NVIDIA NIM connection/catalogue integration.
- Include all current NVIDIA API Catalog Free Endpoint entries, including partner-published models, with individually documented use cases and verified metadata.
- Add generic OpenAI-compatible support and native OpenAI, Anthropic and Gemini adapters.
- Implement durable conversations, streaming, model selection and usage records on top of the trusted runtime.
- Add explicit task routing, founder-controlled overrides and opt-in, privacy-safe fallbacks.

**Exit:** the founder can connect and test local/hosted providers, inspect a verified model catalogue and select a model for a real conversation. Provider secrets remain outside the renderer; model choice and fallback obey explicit privacy/cost policy.

### Phase 5 — Founder experience foundation

- Define the shared design system, navigation model, venture identity treatment, accessibility and motion rules from the accepted Founder Experience Architecture.
- Build the SIDON Portfolio entry experience using real organization/venture records: venture selection, creation, portfolio context and clear shared-platform status.
- Build the Venture Environment shell with connected Overview/Intelligence, Operations, Knowledge, Departments, Projects, Conversations and Administration perspectives.
- Establish explicit portfolio, venture, project, department and agent context in navigation and runtime contracts.
- Introduce the conversational interaction shell for SIDON Central and venture contexts; support concise clarification and contextual typed inputs.
- Connect conversation to at least one safe, durable operation-intake workflow. Show scope, assumptions and action summary before execution.
- Use honest empty/loading/error/stale states. Any design fixtures must be explicitly marked illustrative; do not present mock activity as live.
- Keep conventional lists, tables, settings and forms available as supporting views.

**Exit:** the founder can open SIDON, explore real ventures, enter a venture environment and start a scoped conversational request that becomes a durable operation. The experience is coherent and accessible, but does not claim that agent execution or live graph telemetry exists before it does.

### Phase 6 — Agent execution platform

- Implement the agent harness, typed run contracts and context assembly on top of the Model Hub delivered in Phase 4.
- Add local/remote model adapters with data-policy-aware routing, cost limits and traceability.
- Implement the scoped tool registry and fail-closed secure broker after durable runtime/workflow foundations; integrate sandboxed execution and untrusted-content handling.
- Add bounded concurrency, agent-run budgets, timeouts, cancellation and durable artifacts.
- Build SIDON Central/Operations Manager coordination and specialist agent definitions (research, product, design, engineering, QA, security, operations, finance) as versioned capabilities—not unbounded autonomous actors.
- Add department intelligence and venture-scoped conversational routing. Accepted requests become durable tasks/operations with typed outputs and traceable handoffs.
- Pin agent, model, skill, procedure and knowledge versions per run.

**Exit:** bounded agent tasks return validated artifacts, full trace, cost attribution and scoped evidence. Denied, unapproved, expired or over-budget side effects cannot execute. Execution does not depend on the desktop being open.

### Phase 7 — Knowledge Universe

- Define canonical source/document/chunk/entity/concept/claim/relationship/evidence/provenance contracts and Obsidian-compatible Markdown vault.
- Implement idempotent ingestion, normalization, deduplication, licensing/provenance, review, correction and version history.
- Implement scope-safe canonical persistence, exact/full-text search and graph traversal before semantic search.
- Benchmark local/remote embeddings and vector stores on real retrieval tasks and Zorin hardware; choose a replaceable index only from measured results.
- Integrate retrieval with agent runs and persist source references.
- Build the interactive desktop Knowledge graph, contextual node/edge inspection, source navigation and focused mobile exploration over authorized runtime APIs.
- Link knowledge to venture conversations, projects, departments and operations through stable identifiers.

**Exit:** every graph edge resolves to authorized evidence/provenance; retrieval is evaluated; indexes are rebuildable; no cross-venture leakage.

### Phase 8 — Operations Universe

- Implement versioned operational event contracts, actor/time attribution, transactional outbox and replayable cursors.
- Derive department/agent/work-item status from canonical workflow state and events.
- Implement scope-safe operational graph, handoff, dependency, timeline, as-of-time replay and bottleneck queries.
- Build the desktop graph/timeline and contextual department, agent and work-item spaces as part of the Venture Environment.
- Connect conversations and approvals to the same canonical operational records.
- Cross-link authorized knowledge sources, skills, procedures and evidence using stable IDs.
- Keep operational state separate from knowledge claims and system telemetry.

**Exit:** every displayed status/node/edge/metric maps to persisted authorized records/events. Replay never re-executes side effects; clients resume without losing events; parallel work, blockers, handoffs, approval waits and recovery are represented accurately.

### Phase 9 — Existing-venture pilot and complete software lifecycle

**Founder decision:** pilot an existing venture. The specific venture and workflow remain to be selected from an inventory; no venture is assumed in this blueprint.

- Inventory existing ventures and choose a bounded, valuable, technically feasible workflow with accessible evidence and a clear founder acceptance test.
- Produce a venture-scoped problem/research dossier and evidence map.
- Turn the validated need into product requirements, architecture and delivery plan.
- Execute design, engineering, code review, automated tests, security/accessibility/performance checks and preview deployment.
- Require founder approval for public release, production changes, external commitments and spending.
- Monitor outcome; gather feedback and record quality, cost, time, rework and human-intervention metrics.

**Exit:** a real deliverable is accepted and used in the selected existing venture. Work is traceable from objective → operation → agent run → artifacts/evidence → review/approval → release/outcome; baselines are recorded.

### Phase 10 — Continuous intelligence and Evolution Engine

- Capture execution experience, failures, outcomes, feedback and evidence with provenance.
- Detect learning gaps from measured performance rather than agent self-assessment alone.
- Version skills, procedures, knowledge, prompts and model profiles.
- Discover lawful learning resources; require approval for paid purchases and licensed material.
- Run isolated experiments, benchmarks, adversarial review and staged promotion.
- Provide rollback and preserve protected identity, policy, permissions, audit and isolation foundations.

**Exit:** improvements beat a recorded baseline; promotion is reviewed, reversible and auditable; production policy/data are never silently rewritten.

### Phase 11 — System Universe and technical operations

**Status:** proposed future capability; not an accepted ADR or implemented system.

- After real integrations/services exist, map services, tools, infrastructure, dependencies, health and diagnostics.
- Link system topology to Operations Universe without conflating infrastructure health with agent department activity.
- Add controlled remediation proposals; consequential remediation remains approval-gated.

**Exit:** topology is derived from real authorized telemetry/inventories, with freshness and provenance visible.

### Phase 12 — Android, voice and private-platform hardening

- Build Android as a secure companion to the same background runtime, with device registration/revocation, task status, notifications and approvals.
- Add push-to-talk, visible transcripts, interruption handling and explicit queued/offline state. Wake word remains deferred pending privacy/reliability review.
- Complete backups, restore, signed packaging/updates, diagnostics, incident exercises, security review and operational readiness.
- Verify resource behavior on founder hardware and provide graceful degraded/offline modes.

**Exit:** Android cannot bypass governance or create a second source of truth; private SIDON meets documented security, reliability, recovery, usability and cost gates.

### Phase 13 — Conditional SaaS readiness

Only after private product readiness and real venture proof:
- Design multi-tenant isolation, entitlements, metering, billing, customer-owned agents, provisioning, support and incident operations.
- Test isolation across databases, search, queues, logs, backups, execution, integrations and model context.
- Require an explicit founder decision before any commercial pilot or public launch.

## 6. Cross-cutting workstreams and dependency order

- **Operating Framework:** universal operation records, SOP governance, lifecycle, workflows, QA/evidence, exception/recovery and audit.
- **Agent Capability System:** profiles, skills, versioning, assignments, evaluation, learning and controlled promotion.
- **Governance:** identity → policy → approvals → budgets/emergency stop → tool broker → audit/settlement.
- **Knowledge Universe:** canonical provenance before vector indexing and graph UI.
- **Operations Universe:** durable workflow/event truth before live graph/timeline.
- **Runtime:** independent supervised lifecycle and durable work before broad agent execution.
- **Founder experience:** build the portfolio, venture and conversational shell early, then connect it progressively to real runtime contracts; never fabricate live state.
- **Conversational interaction:** intent → context resolution → clarification/contextual inputs → scoped operation → governed execution → evidence-backed response.

**Critical dependency:** trusted identity and scope → policy/approval/budget/emergency controls → durable runtime/workflows → Model Hub and conversations → founder experience integration → tool broker → bounded agent execution and department intelligence → evidence-backed Knowledge/Operations graphs → real pilot → measured learning/evolution.

## 7. Explicitly deferred or prohibited shortcuts

- No human employee management, HR, attendance or staff performance scoring.
- No broad autonomous side effects before the governance/tool-broker gate.
- No dependence on the desktop window for durable background work.
- No unattended start-on-login/reboot without explicit authorization and controls.
- No vector database as canonical knowledge store; no Qdrant/graph DB/event broker/Redis without benchmarked need.
- No microservices, Kubernetes, root daemon or Dockerized desktop/runtime without evidence.
- No mock production graph data, fake activity indicators or unexplained productivity scores.
- No commercial SaaS ahead of private product proof.
- No claiming a test/build/CI result that was not actually executed.

## 8. Immediate ordered backlog

1. Refresh continuity and verify merged work, including Operations Universe and desktop icon fix.
2. Complete founder Zorin OS pull/build/test verification while preserving local changes.
3. Produce an implementation baseline report and identify refactoring seams.
4. Modularize desktop/runtime boundaries with behavior-preserving tests.
5. Complete identity/session and governance gaps; expose approval, audit, budget and emergency controls, including transactional audit/outbox.
6. Design and implement background runtime lifecycle and durable workflow engine.
7. Implement the fail-closed tool broker and bounded side-effect boundary.
8. Implement the provider-neutral Model Hub, Ollama and NVIDIA NIM connections, the verified NVIDIA free-endpoint catalogue, and native/compatible cloud adapters.
9. Deliver the immersive Portfolio and Venture Environment plus contextual conversational intake; keep all actions backed by real scoped records.
10. Implement the bounded agent harness and specialist execution on the Model Hub.
11. Add department intelligence and connect canonical Knowledge and Operations graphs as their evidence/read models become real.
12. Select the existing-venture pilot from an explicit venture/workflow inventory.
13. Complete the first end-to-end venture workflow and establish outcome metrics.
14. Build controlled learning/evolution, then Android/voice and private readiness.
15. Consider SaaS only after readiness evidence and explicit approval.

## 9. Planning and change control

This blueprint governs phase ordering but does not replace detailed domain specifications or ADRs. Each work package needs bounded scope, dependencies, implementation notes, acceptance criteria, test plan, rollback plan and evidence record. Changes to founder-confirmed decisions require an explicit founder decision and corresponding ADR update.

Open items intentionally left for later evidence/decision:
- Which existing venture and exact pilot workflow.
- Numeric budgets, concurrency limits, model-specific assignments, routing thresholds and approval thresholds.
- Final background service manager and startup/reboot behavior.
- Final model gateway, sandbox, graph/vector index and notification transport.
- Final packaging/update mechanism and Android connectivity.
