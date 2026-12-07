# SIDON Current Project State

> Live handoff snapshot. Verify GitHub, open PRs and CI again before relying on time-sensitive status.

**Last updated:** 2026-12-07  
**Default branch:** main  
**Latest main commit before this branch:** 3a989ef0bb2b14fa58bd09090bf88a90967597de  
**Latest merged implementation PR:** [#106 — Source-backed entity and claim authoring](https://github.com/richard-mante/sidon/pull/106)  
**Recently merged foundation PRs:** [#92 — NVIDIA Background Noise Removal gRPC integration](https://github.com/richard-mante/sidon/pull/92); [#97 — Jarvis home and Base UI foundation](https://github.com/richard-mante/sidon/pull/97); [#94 — Knowledge Universe ingestion](https://github.com/richard-mante/sidon/pull/94).  
**Latest merged implementation PRs:** [#99 — Free local voice provider foundation](https://github.com/richard-mante/sidon/pull/99); [#100 — Knowledge Universe full-text search](https://github.com/richard-mante/sidon/pull/100); [#101 — Knowledge search workspace](https://github.com/richard-mante/sidon/pull/101); [#102 — Private note and Markdown ingestion](https://github.com/richard-mante/sidon/pull/102); [#103 — Knowledge source library](https://github.com/richard-mante/sidon/pull/103); [#104 — Evidence-backed Knowledge graph foundation](https://github.com/richard-mante/sidon/pull/104).  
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

## Current Jarvis experience (merged PR #97)

- ADR 0019 is implemented as the current experience direction: immersive particle presence, minimal navigation and equal voice/text interaction.
- The conversation-first home, compact navigation rail, Base UI + Animate UI desktop primitives and evidence-based particle states are merged to main.
- The particle presence currently reflects ready/thinking/unavailable states; it is not yet connected to real microphone capture, speech transcription, speech synthesis or execution lifecycle signals.
- No always-on listening or nonfunctional microphone control is presented. Voice remains a next implementation milestone using explicit push-to-talk.
- Local frozen install, typecheck, tests, desktop build, Rust checks and native visual review remain unverified.

## Verified implementation state

### Portfolio, venture and operations foundation

- PR #61 established the founder-first immersive and conversational product direction.
- PRs #62–#65 delivered the data-backed Portfolio entry, first Venture Environment, conversational venture setup and persisted operation-history inspection.
- The runtime has SQLite persistence, authenticated native/runtime communication, scoped organization/venture records, append-only operation and conversation history, and founder-facing desktop surfaces.
- Conversations support persistent venture-scoped threads and message history. Conversation targets include Central, venture, department and agent labels, but current authorization still requires an explicit organization and venture scope; portfolio-wide Central authorization is not enabled.
- Assistant inference is connected to the conversation path, but agent tool execution, department routing and autonomous operations are not implied by chat generation.

### Recently merged desktop foundation

- PR #95 added the desktop workspace contract dependency and corrected several runtime/desktop issues reported during founder verification.
- PR #96 refined the portfolio and venture workspace shell, including constrained side drawers.
- PR #97 is now merged: the authenticated home opens the central conversation workspace, the navigation rail is compact, and desktop interaction wrappers use Base UI + Animate UI instead of a direct Radix dependency.
- Merging these changes is not evidence of a passing workspace test suite or successful Zorin native visual review. Founder-machine verification remains unconfirmed.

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
- PR #90 records exact endpoint URLs, NVCF function IDs and REST/gRPC transport metadata for additional specialist APIs. PR #92 integrates NVIDIA Background Noise Removal over NVCF gRPC with PCM16 WAV validation, explicit cloud consent, founder-only native invocation, private managed artifacts and a runtime request context that avoids holding the manager mutex during long inference. The voice capture UI is not yet wired to invoke BNR.
- Current 37-entry NVIDIA snapshot readiness: **7 chat models integrated; 15 specialist models integrated; 7 specialist APIs verified but not integrated; 4 specialist APIs awaiting endpoint verification; 4 catalogue-only entries.** These states are mutually exclusive. Do not imply all 37 entries are callable through one chat endpoint.
- NVIDIA Free Endpoint access is subject to account eligibility, quotas, availability and model-specific terms. Verify current terms before production use.

### Not yet implemented or not yet connected end-to-end

- Streaming generation, cancellation, inference usage records and robust task-based model routing/fallback.
- OpenAI, Anthropic, Gemini and generic OpenAI-compatible inference adapters.
- Ollama model pull/download management.
- Image/video attachment UX in Conversations; existing multimodal adapters are task-specific and do not make the composer multimodal.
- PDF rendering, multi-page ingestion, artifact management and document review UX.
- Embedding/reranking connected to a complete Knowledge Universe indexing and retrieval pipeline.
- The complete Knowledge Universe remains unfinished: file-backed Markdown vault/export, source versioning, entities, claims, evidence, relationships, review queues, embeddings/vector index, semantic retrieval and graph UI remain outstanding. Scoped lexical full-text search is implemented in PR #100.
- Durable workflow orchestrator, leases, checkpoints, retries, cancellation and recovery.
- A secure tool broker and bounded agent execution. Agent templates/profiles are not proof of executing agents.
- Department routing, real-time Operations Universe graph and autonomous venture operations.
- Full identity hardening, founder MFA/recovery and device/session administration.
- Background runtime lifecycle, unattended operation, Android companion and voice, including the Jarvis-like persistent assistant presence, push-to-talk, speech transcription and spoken responses.

## Next implementation sequence

1. **Verification gate:** verify merged PRs #92, #94 and #97 on the founder's Zorin machine with frozen install, workspace tests/typecheck, desktop build/typecheck, Rust checks and visual review. Preserve uncommitted local changes and record each check honestly.
2. **Complete Knowledge Universe:** extend the merged source/document/chunk ingestion and scoped FTS5 search with a Markdown-compatible file-backed vault, source versioning, entities, claims, evidence, provenance-backed relationships, review workflow and graph UI. Then benchmark local semantic retrieval before considering any hosted free endpoint.
3. **Real voice pipeline:** benchmark free local STT/TTS candidates on the founder's hardware, implement explicit push-to-talk, transcription, spoken responses, interruption/replay and shared conversation context. Connect particle states only to real audio/runtime signals. BNR is integrated as a backend capability but not yet wired to voice capture. ADR 0021 prohibits paid inference and hosted speech processing in the first release.
4. **Governance/control plane:** complete identity/session controls, scope-aware audit/outbox, founder-facing permissions/approvals/budget/emergency controls and atomic policy/budget/emergency checks before enabling side effects.
5. **Durable runtime and workflow engine:** implement versioned workflow definitions, dependency execution, leases, checkpoints, retries, cancellation, approval waits, recovery and replayable events.
6. **Agent harness and tool broker:** only after identity, policy, budget, emergency stop, audit and durable workflow enforcement are complete. Start with a bounded, read-only task and evidence-backed output.
7. **Operations Universe:** derive visualizations from canonical operations, workflow events, agent runs, dependencies and evidence. No synthetic graph activity.
8. **Pilot:** select an existing venture and one bounded software workflow; measure quality, cost, elapsed time, rework and human intervention.

## Verification evidence

The latest inspected push workflow for the merged implementation commit c9da627776a0fb8e0777ba1ba4fa7aab82f79fc8 is run [#47847368876](https://github.com/richard-mante/sidon/actions/runs/47847368876). It reports completed/failure; both runtime and desktop jobs expose no steps or downloadable logs, so the cause is unknown. No local Zorin verification of the merged PRs has been confirmed.

Do not claim a build, test suite, Rust check or native visual review passed unless it was actually executed successfully. A merged PR and authored tests are not verification.

## Continuity rules

- Repository source, ADRs, specifications, PRs and test evidence are canonical—not chat summaries.
- Inspect current main, open PRs, commits and CI before each implementation slice.
- Keep changes focused on a branch and PR; review actual diffs and safety boundaries before merging.
- Update this snapshot, the dated session log and changelog after meaningful work.
- Preserve the founder-approved graph-driven, conversation-first, software-first and agent-only product identity.


## 2026-12-07 — Base UI + Animate UI and central assistant home (merged PR #97)

- Replaced desktop Radix-based wrappers with Animate UI's Base UI-backed primitives for dialogs, alert dialogs, sheets, menus, popovers, selects, checkboxes, switches, tabs and tooltips. Scroll areas and separators use Base UI directly because Animate UI does not currently provide those primitives.
- Removed the desktop `radix-ui` dependency, added `@base-ui/react` and `@animate-ui/react`, and updated the pnpm lockfile for their resolved peer/runtime dependencies.
- Changed the root route and unknown-route fallback to open the central conversation workspace. The old venture overview remains accessible as a route but is no longer part of the navigation rail.
- Removed the embedded 280px conversation sidebar. Recent threads now appear as a compact horizontal history strip, with provider/model controls in a restrained toolbar and the composer anchored at the bottom.
- The first venture-scoped conversation is created when the central workspace is opened and the selected venture has no conversation history. The workspace header exposes the existing venture selector so scope remains explicit.
- This remains a source change on an open PR. GitHub Actions has previously failed before steps were allocated; no local typecheck, build, tests or Zorin visual review have been run. Do not treat the lockfile or API migration as verified until the frozen install and desktop checks pass.


## 2026-12-07 — Knowledge Universe ingestion (merged PR #94)

- Added scoped Zod contracts and SQLite migration 3 for immutable knowledge sources, documents and chunks.
- Added bounded, local-only, idempotent Markdown/plain-text ingestion with SHA-256 digests and deterministic overlapping chunks.
- Added authenticated runtime create/list/get operations with venture-scope enforcement and not-found masking for unauthorized document details.
- Source metadata records origin, owner, license, usage constraints and acquisition time. The complete vault, evidence graph, search and retrieval remain future work.


## 2026-12-07 — Free-model-only policy and local voice contracts

- ADR 0021 establishes the free-model-only rule: no paid APIs, subscriptions, usage-based inference or paid fallback. Hosted model endpoints remain eligible only when their exact access terms are explicitly free and require no billing commitment.
- Added provider-neutral local speech contracts and a runtime registry that accepts only local/free STT and TTS providers. Audio is represented as bounded in-memory bytes rather than serialized through the 64 KiB runtime IPC frame.
- whisper.cpp and Kokoro 82M remain benchmark candidates only. No model weights or runtime were downloaded, installed, or benchmarked by this change.
- The first voice experience remains explicit push-to-talk with no wake word or background capture.


## 2026-12-07 — Knowledge Universe lexical search and desktop entry

- PR #100 merged SQLite FTS5 lexical search with BM25 ranking, literal tokenized queries, bounded snippets and runtime venture-scope enforcement. Migration 4 backfills the index from existing immutable chunks and keeps it synchronized on new chunk inserts.
- PR #101 adds a dedicated Knowledge route and invokes the authenticated native search command. PR #102 adds private-note and Markdown/plain-text ingestion. PR #103 adds the source library list. The next increment adds the provenance-backed entity/claim/review model and accepted-edge graph query. Semantic retrieval, source versioning and a file-backed Markdown vault remain future work.
- PR #99 established local/free STT and TTS contracts; no speech engine or model assets are yet installed.


## 2026-12-07 — Knowledge source ingestion UI

- Added a compact internal-note editor and Markdown/plain-text import flow to the Knowledge workspace.
- Imports are read in the desktop webview and submitted to the authenticated native ingestion command; source/document records are scoped to the active venture and retain private/internal usage constraints.
- The initial UI enforces the existing 8,000-character document limit. External-source licensing metadata, larger file handling, Markdown vault synchronization and version history remain future work.


## 2026-12-07 — Knowledge source library

- The Knowledge workspace now lists the active venture's canonical sources through the authenticated source-list command.
- The source library displays source type, origin, license metadata, document count and acquisition/creation context. It refreshes after a successful note or Markdown/text import and resets when the active venture changes.


## 2026-12-07 — Knowledge graph provenance model

- Added a scoped entity registry, immutable claims and evidence records, plus append-only human review events.
- Claim evidence must exactly match offsets and excerpt text from a source-backed immutable document chunk. Entity and evidence references are constrained to the same venture.
- Only the latest human-accepted entity-to-entity claims appear as graph edges. Proposed, rejected, text-valued and superseded claims do not become graph edges.
- This is a data/API foundation; no graph visualization or automatic entity extraction is included.


## 2026-12-07 — Knowledge graph workspace

- Added an initial graph exploration panel over real venture entities and accepted relationship queries.
- The graph uses a responsive, scrollable SVG layout with keyboard-accessible entity/edge selection and an accessible claims list.
- The panel surfaces source excerpts, licensing/usage constraints and review history, and supports explicit human accept/reject review for proposed claims.
- This is an initial graph explorer, not yet a force-directed Obsidian-style canvas. Entity/claim authoring UI and automatic local-model extraction remain future increments.


## 2026-12-07 — Knowledge claim authoring

- Added a venture-scoped document listing command with source provenance metadata, so the graph workspace can choose evidence documents without loading every document's full content.
- The graph workspace now supports creating canonical entities and manual claims, selecting a source document/chunk, and citing an exact excerpt with validated source offsets.
- New claims enter the proposed state and require explicit human acceptance or rejection before becoming graph edges. No model inference is used to author canonical claims.


## 2026-12-07 — Knowledge claim authoring shipped

- PR #106 adds a scoped document-summary API, including source license and usage metadata, without returning full document bodies in library queries.
- The graph workspace now supports manual entity creation and claim authoring from a selected source document/chunk. Evidence excerpts must match the source chunk exactly; source-relative offsets are persisted.
- Claims begin proposed and require a human review decision. Only accepted entity-to-entity claims become graph edges.
- No model calls are used in the authoring workflow. Semantic retrieval, local model-assisted proposals, multiple evidence citations in the UI, source version history and a force-directed graph layout remain future work.

## Verification checkpoint

- GitHub Actions jobs for the recent PRs have failed before allocating job steps (steps: null, no logs), so there is no successful CI evidence yet.
- Local frozen install, runtime tests, typecheck, desktop build, Rust check and visual review on the founder's Zorin machine remain outstanding.
- No paid model APIs or hosted inference are part of the Knowledge implementation.
