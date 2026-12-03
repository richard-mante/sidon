# SIDON Roadmap

This roadmap is directional. Scope and sequencing will be revised as assumptions are tested. SIDON is desktop-first, with a portable core and a long-term path toward an AI-native operating environment.

## Phase 0 — Define the system
- [x] Create SIDON repository and initial documentation baseline.
- [x] Record initial vision, lifecycle, and architectural principles.
- [x] Define desktop-first architecture and long-term OS evolution path.
- [ ] Decide initial operating scope: own ventures, multiple managed ventures, or external platform.
- [ ] Decide autonomy and approval policy.
- [ ] Decide local/cloud deployment and data residency posture.
- [ ] Benchmark candidate desktop, runtime, workflow, storage, and model technologies.
- [ ] Record accepted architecture decision records.

## Phase 1 — Desktop foundation and local runtime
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
- Organization, venture, project, department, agent, task, and workflow domain model.
- Agent registry, tool registry, policy engine, approval inbox, and event bus.
- Minimal command centre with runtime health, agent activity, tasks, approvals, and usage.
- Local knowledge and artifact management with venture-level isolation.
- Observability for traces, logs, model usage, latency, and cost.

**Exit condition:** a human can create a task, assign a bounded agent, inspect evidence and outputs, approve a consequential step, and resume a durable workflow.

## Phase 3 — Opportunity discovery and research
- Research briefs; problem, customer, competitor, trend, and business-model analysis.
- Source capture, evidence grading, uncertainty and assumption tracking.
- Opportunity dossiers with repeatable scoring criteria.

**Exit condition:** SIDON produces traceable opportunity dossiers whose material claims link to sources.

## Phase 4 — AI Boardroom
- Independent assessments before group discussion.
- Structured critique, rebuttal, evidence requests, and chair synthesis.
- Proceed, revise, hold, or reject decisions with recorded rationale.

**Exit condition:** decisions are reproducible from evidence, dissent, and documented reasoning.

## Phase 5 — Real-world validation
- Interview and experiment planning, consent-aware research records.
- Landing pages, prototypes, surveys, usability tests, and behavioral evidence.
- Validation reports distinguishing stated interest from actual behavior.

**Exit condition:** an opportunity cannot be marked validated solely from agent-generated opinions or hypothetical personas.

## Phase 6 — Product creation
- Product strategy, PRD, journeys, UX, architecture, and delivery planning.
- Engineering task decomposition and isolated execution.
- Tests, reviews, security checks, preview environments, and release approvals.

## Phase 7 — Venture operations and growth
- Integrations, customer feedback, analytics, support, finance, and usage reporting.
- Monitoring, incident workflows, marketing, sales, and growth experiments.
- Venture health and portfolio-level reporting.

## Phase 8 — Adaptive intelligence
- Evaluated memory and skill improvement.
- Benchmark-driven model routing and specialized model profiles.
- Curated fine-tuning pipelines and model registry.
- Offline evaluation, controlled promotion, monitoring, and rollback.

Learning foundations begin early. Fine-tuning is introduced only when high-quality data and measurable benefit justify it.

## Long-term exploration — SIDON OS
- Evolve the local runtime into a stable, supervised platform service.
- Integrate approved applications, devices, local models, and system services.
- Evaluate a Linux-based distribution or desktop environment with SIDON pre-integrated.
- Build recovery, signed system updates, hardware-aware scheduling, and system-wide permission controls.

This is not part of the first release. Prove the desktop product and runtime before attempting an operating-system distribution.
