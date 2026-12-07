# SIDON Current Project State

> Live handoff snapshot. Verify GitHub, open PRs and CI again before relying on time-sensitive status.

**Last updated:** 2026-12-07  
**Default branch:** main  
**Latest main commit:** 21a0ff7e43c37d399233df9e23e7b2314b6afb7b  
**Latest merged implementation PR:** [#96 — Refine SIDON portfolio and venture workspace shell](https://github.com/richard-mante/sidon/pull/96)  
**Recently merged foundation PRs:** [#95 — Desktop startup dependency and NVIDIA catalogue fixes](https://github.com/richard-mante/sidon/pull/95); [#96 — Portfolio and venture workspace shell](https://github.com/richard-mante/sidon/pull/96).  
**Latest merged documentation PR:** [#91 — Reconcile SIDON documentation after PR #90](https://github.com/richard-mante/sidon/pull/91)  
**Superseded PRs:** [#84](https://github.com/richard-mante/sidon/pull/84) and [#85](https://github.com/richard-mante/sidon/pull/85) were reviewed and closed without merging because their GLiNER2/Ising backend changes duplicate or are superseded by #88 and #89. PR #84's synthetic-data PII test UI/local preview remains a possible future, separately adapted improvement; it was not merged.

## Product direction

SIDON is a private, founder-first, AI-powered operating environment for a portfolio of independent software ventures. Its primary experience is immersive, graph-driven and conversational—not a conventional dashboard/CRUD application.

- Open into the conversation-first SIDON home within an explicit active-venture context; use the minimal rail and venture selector to open or switch to the Portfolio and other ventures.
- Connect intelligence, Operations Universe, Knowledge Universe, departments, projects, conversations and agents.
- Use conversation as the default interaction; reveal contextual typed inputs only when structured information is needed. Forms remain for genuinely dense configuration.
- Visualize actual canonical records and execution state. Never fabricate graph edges, activity or agent progress for visual effect.
- SIDON manages AI agents, workflows and software systems, not human employees.
- Keep venture data, memory, credentials, budgets and records isolated by default.
- Preserve founder authority, least privilege, explicit permissions, budgets, approvals, emergency stop and audit.
- Linux desktop first; Android is a future companion to the same durable runtime. SaaS remains conditional on real-world proof.

Authoritative product references: [ADR 0017](../decisions/0017-founder-experience-and-conversational-interaction.md), [Founder Experience Architecture](../product/experience-architecture.md), [ADR 0018](../decisions/0018-provider-neutral-model-hub.md), and [Model Hub Architecture](../architecture/model-hub.md).

## Current Jarvis redesign work (open PR #97)

- Founder-approved decisions are recorded in [ADR 0019](../decisions/0019-jarvis-like-immersive-assistant-experience.md): immersive visual personality, minimal navigation and equal voice/text interaction.
- The open Jarvis foundation branch replaces the placeholder orb/orbit with a canvas particle formation and changes the venture sidebar to a compact icon rail. These changes are committed but not merged.
- Voice capture, speech transcription/synthesis, persistent portfolio-wide conversation context and durable background execution remain unimplemented. No microphone control is presented until a real audio pipeline exists.
- The latest GitHub Actions Phase 0 run failed with empty job-step lists; it provided no build/test output. Local typecheck, tests, desktop build, Rust checks and visual review remain unverified.

## Verified implementation state

### Portfolio, venture and operations foundation

- PR #61 established the founder-first immersive and conversational product direction.
- PRs #62–#65 delivered the data-backed Portfolio entry, first Venture Environment, conversational venture setup and persisted operation-history inspection.
- The runtime has SQLite persistence, authenticated native/runtime communication, scoped organization/venture records, append-only operation and conversation history, and founder-facing desktop surfaces.
- Conversations support persistent venture-scoped threads and message history. Conversation targets include Central, venture, department and agent labels, but current authorization still requires an explicit organization and venture scope; portfolio-wide Central authorization is not enabled.
- Assistant inference is connected to the conversation path, but agent tool execution, department routing and autonomous operations are not implied by chat generation.

### Recently merged desktop foundation

- PR #95 added the desktop workspace contract dependency and corrected several runtime/desktop issues reported during the founder's local verification attempt. The PR's NVIDIA catalogue documentation aliases were explicitly marked provisional and still require individual verification or correction; do not treat those aliases as verified model-specific references.
- PR #96 made the portfolio the initial authenticated landing surface, simplified the venture workspace shell and constrained side drawers to a 30rem maximum width. PR #97 changes the proposed landing route to the conversation-first assistant home while keeping Portfolio and venture selection accessible.
- On `main`, PR #96 still uses the previous Radix-based wrappers. The open PR #97 branch replaces the desktop's direct Radix dependency with Base UI + Animate UI and migrates the interaction wrappers. This branch work is not merged or build-verified yet.
- Neither merge is evidence of a passing workspace test suite or successful Zorin native visual review. Founder-machine verification after these merges remains unconfirmed.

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
- Background runtime lifecycle, unattended operation, Android companion and voice, including the Jarvis-like persistent assistant presence, push-to-talk, speech transcription and spoken responses.

## Next implementation sequence

1. **Verification gate:** verify merged PRs #95/#96 and open PR #97 on the founder's Zorin machine with frozen install, workspace typecheck/tests, desktop typecheck/build, Rust checks and interaction/visual review. Preserve uncommitted local changes. Record each check as passed, failed, blocked or not run; a merged PR is not verification.
2. **Jarvis-like experience foundation:** the Base UI + Animate UI primitive migration and conversation-first SIDON home are implemented on the open Jarvis branch. They still require a successful frozen install, desktop typecheck/build, native visual review and merge. Add voice only through explicit push-to-talk and a real audio pipeline; do not add decorative or nonfunctional microphone controls.
3. **Governance/control plane:** audit the actual implementation against the blueprint. Complete the missing identity/session controls, scope-aware audit/outbox, founder-facing permissions/approvals/budget/emergency controls, and atomic policy/budget/emergency checks before enabling any side effects.
4. **Durable runtime and workflow engine:** define and test versioned workflow definitions, dependency execution, leases, checkpoints, retries, cancellation, approval waits, recovery and replayable events.
5. **Knowledge Universe vertical slice:** build canonical source/document/chunk/entity/concept/claim/evidence/provenance records, Markdown-compatible source vault, idempotent ingestion and review, exact/full-text search and scope-safe retrieval. Then connect the already-integrated embedding/reranking adapters with explicit per-task cloud consent and evaluation.
6. **Agent harness and tool broker:** only after identity, policy, budget, emergency stop, audit and durable workflow enforcement are complete. Start with a bounded, read-only task and evidence-backed output; add side effects only behind explicit grants and approval.
7. **Operations Universe:** derive visualizations from canonical operations, workflow events, agent runs, dependencies and evidence. No synthetic graph activity.
8. **Multimodal and provider expansion:** add document attachments/PDF rendering, image input, streaming/cancellation, usage accounting and additional provider adapters as separately verified vertical slices.
9. **Pilot:** select an existing venture and one bounded software workflow; measure quality, cost, elapsed time, rework and human intervention.

## Verification evidence

The latest inspected push workflow for main commit 66d9c0395a829e8a97f4baaf85b5403fe8aa60e2 is run [#618](https://github.com/richard-mante/sidon/actions/runs/47815767626), reported as **completed / failure**. Both runtime and desktop jobs expose no steps and their log downloads return BlobNotFound, so the cause cannot be diagnosed from available evidence. PR #91's pull-request workflow #616 had the same missing-step/log condition. No local Zorin verification of this commit has been confirmed.

Do not claim a build, test suite, Rust check or native visual review passed unless it was actually executed successfully. A merged PR and authored tests are not verification.

## Continuity rules

- Repository source, ADRs, specifications, PRs and test evidence are canonical—not chat summaries.
- Inspect current main, open PRs, commits and CI before each implementation slice.
- Keep changes focused on a branch and PR; review actual diffs and safety boundaries before merging.
- Update this snapshot, the dated session log and changelog after meaningful work.
- Preserve the founder-approved graph-driven, conversation-first, software-first and agent-only product identity.


## 2026-12-07 — Base UI + Animate UI and central assistant home (open PR #97)

- Replaced desktop Radix-based wrappers with Animate UI's Base UI-backed primitives for dialogs, alert dialogs, sheets, menus, popovers, selects, checkboxes, switches, tabs and tooltips. Scroll areas and separators use Base UI directly because Animate UI does not currently provide those primitives.
- Removed the desktop `radix-ui` dependency, added `@base-ui/react` and `@animate-ui/react`, and updated the pnpm lockfile for their resolved peer/runtime dependencies.
- Changed the root route and unknown-route fallback to open the central conversation workspace. The old venture overview remains accessible as a route but is no longer part of the navigation rail.
- Removed the embedded 280px conversation sidebar. Recent threads now appear as a compact horizontal history strip, with provider/model controls in a restrained toolbar and the composer anchored at the bottom.
- The first venture-scoped conversation is created when the central workspace is opened and the selected venture has no conversation history. The workspace header exposes the existing venture selector so scope remains explicit.
- This remains a source change on an open PR. GitHub Actions has previously failed before steps were allocated; no local typecheck, build, tests or Zorin visual review have been run. Do not treat the lockfile or API migration as verified until the frozen install and desktop checks pass.
