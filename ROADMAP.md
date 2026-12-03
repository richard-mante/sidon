# SIDON Roadmap

This roadmap is directional. Scope and sequencing will be revised as assumptions are tested.

## Phase 0 — Define the system
- [x] Create the SIDON repository and initial documentation baseline.
- [x] Record the initial vision and architectural principles.
- [ ] Decide initial operating scope: own ventures, multiple managed ventures, or a platform for external users.
- [ ] Decide autonomy and approval policy.
- [ ] Decide deployment posture: local-first, cloud-first, or hybrid.
- [ ] Research candidate orchestration, workflow, storage, and model-serving technologies.
- [ ] Create accepted architecture decision records.

## Phase 1 — Desktop foundation and factory runtime
- Tauri 2 desktop-shell technical spike and architecture decision.
- Portable SIDON Core separated from UI and OS-specific APIs.
- Supervised local runtime with authenticated IPC and health checks.
- SQLite-backed local persistence, migrations, backups, and recovery.
- Agent harness, tool broker, permissions, audit log, and durable task execution.
- Local model gateway and optional remote model adapters.
- Offline queueing and explicit synchronization behavior.
- Native packaging, signed updates, and rollback strategy.

**Exit condition:** SIDON launches as a desktop app, starts its local runtime, creates and runs a bounded agent task, persists its trace and artifacts, survives restart, and remains useful offline for supported local work.

## Phase 2 — Factory foundation and command centre
- Organization, venture, project, department, agent, task, and workflow data model.
- Standard agent harness and tool permission registry.
- Durable workflow execution, retries, checkpoints, and human approval gates.
- Event intake, internal event bus, task coordination, and audit trail.
- Shared knowledge and memory foundations with venture-level isolation.
- Minimal command-centre dashboard.
- Usage, cost, tracing, and operational visibility.

**Exit condition:** a human can create a task, assign a bounded agent, observe its execution, inspect evidence and outputs, approve a consequential step, and resume a durable workflow.

## Phase 2 — Opportunity discovery
Research briefs; problem, customer, competitor, trend, and business-model analysis; source capture; evidence grading; opportunity dossiers.

**Exit condition:** SIDON can produce a traceable opportunity dossier whose claims link to sources and whose assumptions are explicit.

## Phase 3 — AI Boardroom
Independent agent assessments; structured critique and rebuttal; evidence requests; chair synthesis; proceed/revise/hold/reject decisions.

**Exit condition:** a board decision is reproducible from its evidence and recorded reasoning.

## Phase 4 — Real-world validation
Interview and experiment planning; consent-aware research; landing pages, prototypes, surveys, usability tests; behavioral evidence.

**Exit condition:** an opportunity cannot be marked validated solely from agent-generated opinions or hypothetical personas.

## Phase 5 — Product creation
Product strategy, PRD, journeys, UX, architecture, engineering task decomposition, isolated execution, tests, reviews, security checks, preview environments, release approvals.

## Phase 6 — Venture operations and growth
Integrations, customer feedback, analytics, support, finance and usage reporting, monitoring, incidents, marketing, sales, and growth experiments.

## Phase 7 — Adaptive intelligence
Evaluated memory and skill improvement; benchmark-driven model routing; curated fine-tuning pipelines; offline evaluation, controlled promotion, monitoring, and rollback.

Learning infrastructure begins early, but model fine-tuning is introduced only when there is enough high-quality data and a measurable reason.
