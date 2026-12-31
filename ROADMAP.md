# SIDON Roadmap

**Authoritative direction:** founder-first, private, immersive, graph-driven and conversational operating environment evolving toward the autonomous digital enterprise defined in [the Strategic Constitution](docs/vision/strategic-constitution.md). SIDON should proactively discover and validate opportunities, coordinate owner-approved ventures, operate and grow the portfolio, and continuously learn and improve within strict governance. Initial implementation remains software-first. The detailed phase plan lives in the [Project-Wide Implementation Blueprint](planning/implementation/PROJECT-BLUEPRINT.md). If older roadmap text conflicts with that blueprint or ADR 0017/0018, the blueprint and accepted ADRs govern.

## Product reorientation — 2026-12-08

The founder-confirmed organization model is [SIDON Organization Operating Model](docs/product/organization-operating-model.md), under the broader [Autonomous Digital Enterprise Strategic Constitution](docs/vision/strategic-constitution.md): SIDON is the owner's AI employee and operating intelligence for a founder/CEO running multiple independent ventures. Its long-term mandate includes proactive opportunity discovery, honest validation, owner-approved venture formation, autonomous authorized operations, internet identity and controlled self-improvement. The conversational executive interface is the front door; departments, agents, operations and knowledge form the organization behind it. This supersedes positioning SIDON primarily as a chatbot with separate feature modules.

Immediate sequence: truthful code/schema/API/UI map and verified baseline → canonical organization/venture/department/agent/assignment/run model → one real governed execution workflow → scoped Knowledge retrieval → read-only repository onboarding → controlled opportunity discovery/feasibility → unified living organization interface. PR #117 merged runtime-owned SIDON identity and venture context into Ollama and NVIDIA inference; it is foundational, not agent execution. Local verification remains unconfirmed.

## JARVIS experience priority — 2026-12-08

The founder confirmed a full JARVIS-style operating environment, including a living GPU presence, shared voice/text conversation, natural-language command execution, in-app navigation, scoped project/file operations, separately permissioned external desktop control, read-only Linux telemetry and resource-aware scheduling. Push-to-talk first; no wake word or always-on microphone by default. The command path must be typed, scoped, cancellable, auditable and governed by the trusted runtime—not an unrestricted shell or generic click executor. See [JARVIS Experience](docs/product/jarvis-experience.md).

Immediate sequence: typed native navigation intents → local push-to-talk/STT/shared conversation/TTS/interruption → real presence events/audio reactivity → read-only system telemetry → narrow governed computer-use adapters → integration with durable agent runs. This priority complements the organization operating model; it does not replace the underlying department/agent architecture.

## Accepted product decisions

- SIDON opens into an interactive portfolio of ventures; selecting a venture enters its own coherent environment.
- The venture environment connects intelligence/analytics, Operations Universe, Knowledge Universe, departments, projects and conversations.
- Operations and Knowledge are separate but connected, evidence-backed graph experiences.
- Conversation is the default way to express intent. Contextual typed inputs appear when needed; full forms remain for dense configuration and structured work.
- Dark-first, premium, futuristic visual language with purposeful motion, accessibility and truthful data visualization.
- Conventional lists, tables and settings support the immersive experience rather than define it.
- SIDON manages AI agents and software systems, not human employees.
- The private founder product comes first; SaaS is conditional on real-world proof.
- Conversation and visual UI never bypass runtime authorization, scope, policy, budgets, approvals, emergency stop or audit.

See [ADR 0017](docs/decisions/0017-founder-experience-and-conversational-interaction.md), [ADR 0018](docs/decisions/0018-provider-neutral-model-hub.md), [Founder Experience Architecture](docs/product/experience-architecture.md) and [Model Hub Architecture](docs/architecture/model-hub.md).

## Accepted AI infrastructure direction

- A first-class provider-neutral Model Hub is required before real assistant conversations and agent execution.
- Initial provider support: Ollama local models, NVIDIA NIM/API Catalog (including all currently listed Free Endpoint entries), generic OpenAI-compatible servers, and native OpenAI, Anthropic and Gemini adapters.
- Model metadata must describe each model's actual strengths, modalities, tool support, context, access class, privacy boundary and last-verified source.
- Founder-controlled model selection and explicit fallback; never silently move data from local to cloud or from free to paid inference.
- See [ADR 0018](docs/decisions/0018-provider-neutral-model-hub.md) and [Model Hub Architecture](docs/architecture/model-hub.md).

## Current implementation status — 2026-12-07

The roadmap below remains the dependency and target sequence, not a claim that earlier phases are all untouched. Several founder-experience and Model Hub vertical slices were deliberately delivered ahead of the original phase ordering.

**Delivered slices:** Portfolio and initial Venture Environment (PRs #62–#65); provider-neutral Model Hub foundations and 37-entry NVIDIA catalogue (PRs #66–#71); persistent scoped conversations and local/NVIDIA inference (PRs #72, #73 and #75); specialist NVIDIA adapters (PRs #78, #79 and #81); specialist response hardening (PR #87); GLiNER2 PII detection (PR #88); Ising Calibration vision analysis (PR #89); and eight verified-but-not-integrated NVIDIA endpoint transport records (PR #90).

**Current NVIDIA catalogue readiness:** 7 chat models integrated, 15 specialist models integrated, 7 specialist APIs verified but not integrated, 4 specialist APIs awaiting endpoint verification and 4 catalogue-only entries. See [current project state](docs/continuity/current-state.md) and [Model Hub Architecture](docs/architecture/model-hub.md) for boundaries.

**Still outstanding:** a complete governance/control-plane gate for agent side effects; durable workflow orchestration; secure tool broker and bounded agent execution; Knowledge Universe canonical records, ingestion and retrieval integration; Operations Universe event-derived experience; streaming/cancellation and usage records; multimodal attachment UX; additional provider adapters; background runtime hardening; Android and voice.

**Immediate priority:** deliver the accepted JARVIS vertical slice while preserving the governance and durable-workflow prerequisites: typed SIDON navigation, local push-to-talk pipeline, real presence events, read-only telemetry and then narrowly scoped computer-use adapters. Use current-state and JARVIS experience docs for exact implementation gaps. No unrestricted side effects before trusted authorization, audit, budgets and emergency stop are complete.

## Delivery sequence

### Phase 0 — Reconcile and verify the existing foundation
- Refresh continuity records against current main, merged PRs and CI.
- Verify the current founder-machine build/test baseline without discarding local changes.
- Inventory code hotspots and record pass/fail/blocked/not-run evidence.

### Phase 1 — Engineering foundation and modularization
- Establish domain/package boundaries, migration discipline, typed runtime contracts, test layers and observability.
- Modularize desktop and runtime without unnecessary behavior changes.
- Preserve local-first/native development and optional supporting infrastructure.

### Phase 2 — Identity, security and governance
- Complete required identity/session controls, policy, approvals, budgets, emergency stop and audit/outbox.
- Keep the tool broker fail-closed and do not enable model/tool side effects before the complete enforcement path is verified.

### Phase 3 — Background runtime and durable workflows
- Implement durable workflow definitions, dependencies, leases, checkpoints, retries, cancellation, approval waits and recovery.
- Ensure work can continue independently of the desktop when explicitly enabled.
- Implement durable events and replay semantics needed by Operations Universe.

### Phase 4 — Model Hub and conversational intelligence foundation
- Define provider-neutral inference contracts, model registry, capability taxonomy and secure credential references.
- Implement Ollama discovery/local inference and NVIDIA NIM connection/catalogue integration.
- Include all currently published NVIDIA API Catalog Free Endpoint entries, including partner-published models, with individually documented use cases and verified metadata.
- Add generic OpenAI-compatible support and native OpenAI, Anthropic and Gemini adapters.
- Implement durable conversations, streaming, model selection and usage records on top of the trusted runtime.
- Add explicit task routing, founder-controlled overrides and opt-in, privacy-safe fallbacks.

### Phase 5 — Founder experience foundation
- Build the SIDON Portfolio and venture selection/creation experience.
- Build the Venture Environment shell and coherent navigation across intelligence, operations, knowledge, departments, projects, conversations and administration.
- Establish design system, motion, accessibility and venture identity.
- Add conversational intake with context resolution, clarification and contextual inputs.
- Connect at least one conversational request to a durable, scoped operation.

### Phase 6 — Agent execution and department intelligence
- Implement model gateway, agent harness, secure tool broker, bounded execution, evidence and cost attribution.
- Introduce SIDON Central, venture intelligence, department coordination and contextual conversations.
- Preserve human approvals for consequential actions.

### Phase 7 — Knowledge Universe
- Build provenance-aware canonical records, source vault, exact/full-text search and graph traversal.
- Integrate scoped retrieval with agents and conversations.
- Build the interactive knowledge graph only after real records and scope-safe queries exist.

### Phase 8 — Operations Universe
- Build event-derived department/agent/work graphs, synchronized timeline, handoffs, dependencies, replay and bottleneck analysis.
- Connect graph interactions to real operations, conversations, approvals and evidence.

### Phase 9 — Existing-venture pilot
- Select a real venture and bounded workflow with an explicit founder acceptance test.
- Deliver an end-to-end research → product → engineering → QA → review workflow.
- Measure usefulness, quality, cost, time, rework and human intervention.

### Phase 10 — Learning and Evolution Engine
- Capture real experience, detect capability gaps, evaluate improvements and promote versioned changes safely.
- Preserve rollback and protected security/governance foundations.

### Phase 11 — System Universe and technical operations
- Explore service/tool/infrastructure topology only after real integrations and telemetry exist.

### Phase 12 — Android, voice and private-platform hardening
- Build Android as a companion to the same runtime; add push-to-talk and operational notifications.
- Complete backup, recovery, packaging, security and usability readiness.

### Phase 13 — Conditional SaaS readiness
- Consider tenant configuration, billing, onboarding, support and commercial pilots only after private-product readiness and explicit founder approval.

## Cross-cutting work

Operating Framework, Agent Capability System, governance, venture isolation, Knowledge Universe, Operations Universe, founder experience, conversational interaction and runtime reliability remain coordinated workstreams. They must be delivered as connected vertical slices rather than isolated feature inventories.

## Open decisions

- First existing venture and exact pilot workflow.
- Numeric budgets, concurrency limits, model/provider choices and approval thresholds.
- Final background service manager and startup/reboot behavior.
- Final model gateway, sandbox, graph/vector index and notification transport.
- Final packaging/update mechanism and Android connectivity.

Technology selections remain evidence-driven. Do not add infrastructure merely because a futuristic interface could theoretically use it.
