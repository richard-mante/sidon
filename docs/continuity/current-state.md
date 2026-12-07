# SIDON Current Project State

> Live handoff snapshot. Verify GitHub, open PRs and CI again before relying on time-sensitive status.

**Last updated:** 2026-12-07  
**Default branch:** main  
**Latest main commit after documentation reconciliation:** bd5c0ae3e653c030cff7384c66fee1e5053de77f  
**Latest merged implementation PR:** [#90 — Verify remaining NVIDIA specialist endpoint transports](https://github.com/richard-mante/sidon/pull/90)  
**Latest merged documentation PR:** [#93 — Refresh SIDON continuity after PR #91](https://github.com/richard-mante/sidon/pull/93)  
**Current implementation PR under review:** [#94 — Build the first Knowledge Universe ingestion vertical slice](https://github.com/richard-mante/sidon/pull/94)  
**Other open integration PR:** [#92 — Integrate NVIDIA Background Noise Removal over NVCF gRPC](https://github.com/richard-mante/sidon/pull/92). This is unique work, not yet merged; it was reviewed and its RuntimeManager request serialization was corrected on the PR branch. It still needs rebase after #94 and local Zorin verification. Main's NVIDIA specialist count remains 14 until #92 is merged.  
**Superseded PRs:** [#84](https://github.com/richard-mante/sidon/pull/84) and [#85](https://github.com/richard-mante/sidon/pull/85) were reviewed and closed without merging because their GLiNER2/Ising backend changes duplicate or are superseded by #88 and #89. PR #84's synthetic-data PII test UI/local preview remains a possible future, separately adapted improvement; it was not merged.

## Product direction

SIDON is a private, founder-first, AI-powered operating environment for a portfolio of independent software ventures. Its primary experience is immersive, graph-driven and conversational—not a conventional dashboard/CRUD application.

- Open into an interactive Portfolio; select a venture to enter its coherent Venture Environment.
- Connect intelligence, Operations Universe, Knowledge Universe, departments, projects, conversations and agents.
- Use conversation as the default interaction; reveal contextual typed inputs only when structured information is needed. Forms remain for genuinely dense configuration.
- Visualize actual canonical records and execution state. Never fabricate graph edges, activity or agent progress for visual effect.
- SIDON manages AI agents, workflows and software systems, not human employees.
- Keep venture data, memory, credentials, budgets and records isolated by default.
- Preserve founder authority, least privilege, explicit permissions, budgets, approvals, emergency stop and audit.
- Linux desktop first; Android is a future companion to the same durable runtime. SaaS remains conditional on real-world proof.

Authoritative product references: [ADR 0017](../decisions/0017-founder-experience-and-conversational-interaction.md), [Founder Experience Architecture](../product/experience-architecture.md), [ADR 0018](../decisions/0018-provider-neutral-model-hub.md), and [Model Hub Architecture](../architecture/model-hub.md).

## Verified implementation state

### Portfolio, venture and operations foundation

- PR #61 established the founder-first immersive and conversational product direction.
- PRs #62–#65 delivered the data-backed Portfolio entry, first Venture Environment, conversational venture setup and persisted operation-history inspection.
- The runtime has SQLite persistence, authenticated native/runtime communication, scoped organization/venture records, append-only operation and conversation history, and founder-facing desktop surfaces.
- Conversations support persistent venture-scoped threads and message history. Conversation targets include Central, venture, department and agent labels, but current authorization still requires an explicit organization and venture scope; portfolio-wide Central authorization is not enabled.
- Assistant inference is connected to the conversation path, but agent tool execution, department routing and autonomous operations are not implied by chat generation.

### Model Hub and inference

- PRs #66–#71 established provider-neutral contracts, capability profiles, privacy-aware routing foundations, Ollama discovery, secure NVIDIA key storage and a curated 37-entry NVIDIA Free Endpoint catalogue with individual suitability notes.
- PR #73 connected local Ollama non-streaming inference to persisted conversations. It uses installed models and loopback only; model downloads and streaming are not included.
- PR #75 connected NVIDIA hosted chat inference with founder authorization, native keyring-backed credentials and explicit per-message cloud consent. No silent local/cloud fallback.
- PR #78 added three multimodal-capable NVIDIA chat models (the current composer still sends text only), Nemotron 3.5 Embed 1B/8B and Rerank 8B.
- PR #79 added Nemotron Parse (one rendered page image per call), PaliGemma image question-answering, advisory Content Safety classification, and Kumo Tabular/Relational structured prediction.
- PR #81 added Nemotron 3.5 Rerank 1B.
- PR #87 bounded specialist response reads to 8 MiB and enforced exact embedding dimensions.
- PR #88 integrated GLiNER2 PII detection. It sends submitted text to NVIDIA only with explicit cloud consent, validates returned spans, and is detector-only—not automatic redaction or a compliance guarantee.
- PR #89 integrated Ising Calibration 1.5 as a task-specific vision capability. It accepts one PNG/JPEG within the documented 180 kB inline limit, requires explicit cloud consent and uses bounded asynchronous polling. It is not a general chat model.
- PR #90 records exact endpoint URLs, NVCF function IDs and REST/gRPC transport metadata for eight additional specialist APIs. They are verified but not callable through SIDON.
- Current 37-entry NVIDIA snapshot readiness: **7 chat models integrated; 14 specialist models integrated; 8 specialist APIs verified but not integrated; 4 specialist APIs awaiting endpoint verification; 4 catalogue-only entries.** These states are mutually exclusive. Do not imply all 37 entries are callable through one chat endpoint.
- NVIDIA Free Endpoint access is subject to account eligibility, quotas, availability and model-specific terms. Verify current terms before production use.

### Not yet implemented or not yet connected end-to-end

- A first bounded source/document/chunk ingestion vertical slice is under review in PR #94; it is not yet part of main. The complete file-backed vault, entity/claim/evidence/relationship model, review workflow, search and retrieval remain outstanding.
- Streaming generation, cancellation, inference usage records and robust task-based model routing/fallback.
- OpenAI, Anthropic, Gemini and generic OpenAI-compatible inference adapters.
- Ollama model pull/download management.
- Image/video attachment UX in Conversations; existing multimodal adapters are task-specific and do not make the composer multimodal.
- PDF rendering, multi-page ingestion, artifact management and document review UX.
- Embedding/reranking connected to a complete Knowledge Universe indexing and retrieval pipeline.
- Canonical provenance-aware Knowledge Universe records, ingestion/review workflow and evidence-backed graph experience.
- Durable workflow orchestrator, leases, checkpoints, retries, cancellation and recovery.
- A secure tool broker and bounded agent execution. Agent templates/profiles are not proof of executing agents.
- Department routing, real-time Operations Universe graph and autonomous venture operations.
- Full identity hardening, founder MFA/recovery and device/session administration.
- Background runtime lifecycle, unattended operation, Android companion and voice.

## Next implementation sequence

1. **Verification gate:** inspect the latest Actions run and diagnose its failure; run frozen install, workspace typecheck/tests, desktop typecheck/build and Rust checks on the founder's Zorin machine. Preserve uncommitted local changes. Record each check as passed, failed, blocked or not run.
2. **Governance/control plane:** audit the actual implementation against the blueprint. Complete the missing identity/session controls, scope-aware audit/outbox, founder-facing permissions/approvals/budget/emergency controls, and atomic policy/budget/emergency checks before enabling any side effects.
3. **Durable runtime and workflow engine:** define and test versioned workflow definitions, dependency execution, leases, checkpoints, retries, cancellation, approval waits, recovery and replayable events.
4. **Knowledge Universe vertical slice:** build canonical source/document/chunk/entity/concept/claim/evidence/provenance records, Markdown-compatible source vault, idempotent ingestion and review, exact/full-text search and scope-safe retrieval. Then connect the already-integrated embedding/reranking adapters with explicit per-task cloud consent and evaluation.
5. **Agent harness and tool broker:** only after identity, policy, budget, emergency stop, audit and durable workflow enforcement are complete. Start with a bounded, read-only task and evidence-backed output; add side effects only behind explicit grants and approval.
6. **Operations Universe:** derive visualizations from canonical operations, workflow events, agent runs, dependencies and evidence. No synthetic graph activity.
7. **Multimodal and provider expansion:** add document attachments/PDF rendering, image input, streaming/cancellation, usage accounting and additional provider adapters as separately verified vertical slices.
8. **Pilot:** select an existing venture and one bounded software workflow; measure quality, cost, elapsed time, rework and human intervention.

## Verification evidence

The latest inspected push workflow for main commit bd5c0ae3e653c030cff7384c66fee1e5053de77f is run [#620](https://github.com/richard-mante/sidon/actions/runs/47816343385), reported as **completed / failure**. Both runtime and desktop jobs expose no steps and their log downloads return BlobNotFound, so the cause cannot be diagnosed from available evidence. The same missing-step/log condition was observed on runs #615, #616 and #618. PR #94 workflow run [#628](https://github.com/richard-mante/sidon/actions/runs/47818758687) also reports completed/failure; its desktop and runtime jobs expose no steps and log downloads return BlobNotFound. An earlier PR attempt #624 showed the same condition. No local Zorin verification of this commit or PR #94 has been confirmed.

Do not claim a build, test suite, Rust check or native visual review passed unless it was actually executed successfully. A merged PR and authored tests are not verification.

## Continuity rules

- Repository source, ADRs, specifications, PRs and test evidence are canonical—not chat summaries.
- Inspect current main, open PRs, commits and CI before each implementation slice.
- Keep changes focused on a branch and PR; review actual diffs and safety boundaries before merging.
- Update this snapshot, the dated session log and changelog after meaningful work.
- Preserve the founder-approved graph-driven, conversation-first, software-first and agent-only product identity.
