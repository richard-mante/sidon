# SIDON Roadmap

This roadmap is directional. Scope and sequencing will be revised as assumptions are tested. SIDON is desktop-first, with a portable core and a long-term path toward an AI-native operating environment.

## Phase 0 — Define the system
- [x] Create SIDON repository and initial documentation baseline.
- [x] Record initial vision, lifecycle, and architectural principles.
- [x] Define desktop-first architecture and long-term OS evolution path.
- [x] Decide initial scope: multi-venture portfolio factory, capable of serving businesses across industries.
- [x] Decide autonomy: controlled, with approval for consequential actions.
- [x] Decide deployment: hybrid local and optional remote execution.
- [x] Decide desktop target: Linux first.
- [x] Record accepted foundational decisions in ADR 0006.
- [x] Define mobile companion and voice experience direction.
- [x] Select Android as the first mobile platform.
- [x] Establish independent venture operations with AI executive leadership and shared central services.
- [x] Establish continuous research, learning, experimentation, and evaluated skill improvement as a core capability.
- [x] Establish venture-level financial management and central portfolio financial intelligence as required capabilities.
- [x] Establish founder approval for major legal, financial, and strategic commitments.
- [ ] Benchmark candidate desktop, runtime, workflow, storage, mobile, voice, and model technologies.
- [ ] Define financial authority matrix, initial budget controls, and pilot venture.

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
- Organization, multi-venture portfolio, independent venture leadership, project, department, agent, task, and workflow domain model.
- Venture-private data, memory, credentials, financial records, artifacts, and budgets isolated by default.
- Portfolio-level reporting and explicit cross-venture sharing controls.
- Agent registry, tool registry, policy engine, approval inbox, and event bus.
- Controlled-autonomy action classes, payload-bound approvals, budget enforcement, and emergency pause controls.
- Minimal command centre with runtime health, agent activity, tasks, approvals, and usage.
- Local knowledge and artifact management with venture-level isolation.
- Observability for traces, logs, model usage, latency, and cost.

**Exit condition:** a human can create a task, assign a bounded agent, inspect evidence and outputs, approve a consequential step, and resume a durable workflow.

## Phase 3 — Android companion and remote access
- Shared conversation and task contracts across desktop and Android.
- Secure Android device registration, authentication, revocation, and remote access gateway.
- Venture/task status views, push notifications, and deep links.
- Approval inbox, workflow pause/resume/cancel, and remote delegation.
- Offline cached history and explicit queued-command behavior.
- Keep API and domain contracts portable for potential future iOS support.

**Exit condition:** the owner can securely inspect and manage the same durable SIDON workflows from Android without creating a second independent runtime.

## Phase 4 — Voice and JARVIS experience
- Push-to-talk voice sessions on Android and desktop.
- Realtime speech-to-speech benchmark against chained STT/agent/TTS and local speech pipelines.
- Shared conversation state, natural turn-taking, interruption, transcript visibility, and voice settings.
- Voice-to-task creation using typed commands and the shared policy-aware tool broker.
- Spoken briefings and approval read-backs.
- Optional Android wake-word and phone-call access research after the in-app experience is reliable.

**Exit condition:** voice can initiate and follow a durable task, handle interruption, and cannot bypass the same permission and approval controls as text.

## Phase 5 — Opportunity discovery and research
- Continuous, scheduled opportunity research across industries and geographies.
- Problem, customer, competitor, trend, regulation, and business-model analysis.
- Source capture, evidence grading, uncertainty and assumption tracking.
- Opportunity dossiers with repeatable scoring criteria.
- Research budget, source quality, recency, and coverage controls.

**Exit condition:** SIDON produces traceable opportunity dossiers whose material claims link to sources and can be reviewed without treating AI-generated consensus as market validation.

## Phase 6 — AI Boardroom
- Independent assessments before group discussion.
- Structured critique, rebuttal, evidence requests, and chair synthesis.
- Proceed, revise, hold, or reject decisions with recorded rationale.
- Portfolio capacity and financial feasibility considered in venture recommendations.

**Exit condition:** decisions are reproducible from evidence, dissent, and documented reasoning.

## Phase 7 — Real-world validation
- Interview and experiment planning, consent-aware research records.
- Landing pages, prototypes, surveys, usability tests, and behavioral evidence.
- Validation reports distinguishing stated interest from actual behavior.

**Exit condition:** an opportunity cannot be marked validated solely from agent-generated opinions or hypothetical personas.

## Phase 8 — Product and business creation
- Product/service strategy, business plan, operating model, requirements, customer journeys, UX, architecture, and delivery planning.
- End-to-end software creation, testing, review, security checks, preview environments, and release approvals.
- Non-software venture playbooks selected and adapted to the relevant industry.
- Venture formation workspace, brand, team structure, operating plan, and launch readiness.
- Legal registration and regulated activities remain human-authorized and jurisdiction-aware.

## Phase 9 — Venture operations, finance, and growth
- Independent venture leadership and daily operating workflows.
- Venture-level budgets, revenue, expenses, cash flow, forecasts, pricing, and financial reporting.
- Central portfolio financial intelligence, resource allocation, and multi-venture capacity planning.
- Integrations, customer feedback, analytics, support, marketing, sales, and growth experiments.
- Anomaly detection, incident workflows, venture health monitoring, and portfolio reporting.
- Explicit approval and audit for payments, financial commitments, inter-venture transfers, and reserved matters.

**Exit condition:** each venture can operate independently with traceable financial records, while SIDON Central can produce an authorized portfolio view and evidence-backed resource recommendations.

## Phase 10 — Continuous intelligence and adaptive learning
- Continuous discovery of useful books, courses, videos, documentation, articles, research, and technical/design resources.
- Knowledge-gap detection and learning plans tied to observed performance or upcoming work.
- Free-versus-paid resource comparison and approval requests for purchases.
- Experiments that apply new knowledge and measure actual improvement.
- Evaluated memory and versioned skill improvement.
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
