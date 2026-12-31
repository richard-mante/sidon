# SIDON Current Project State

## Roadmap progress snapshot — 2026-12-31

This snapshot supersedes older status summaries below where they conflict. It is based on the current `development` branch and the merged PRs listed here. A merged change is not automatically a verified build or passing test suite.

**Integration branch:** `development` at `14a511bdb521edfda14457630767249297ce3a5f`.
**Release branch:** `main` has not been changed by this work.
**Recent merged implementation:** PR #197 (founder-controlled run cancellation) and PR #198 (durable bounded execution checkpoints).
**Open implementation:** PR #199 (founder-authorized checkpoint resume), 14 commits, six files; tests have not executed because GitHub Actions jobs continue to fail before runner assignment.
**Open documentation:** PR #200 corrects the AI handoff branch/release instruction; documentation-only and not merged.

### Phase status

| Blueprint phase | Status | Evidence / remaining work |
|---|---|---|
| 0 — Baseline verification | **Blocked / incomplete** | Repository and architecture have been inspected, but founder-machine install, tests, typecheck, Rust checks, desktop build and restart verification remain unconfirmed. Actions currently fails before runner assignment. |
| 1 — Engineering foundation | **Partial** | Typed contracts, domain/runtime packages, SQLite persistence and migrations exist. Full modularization, observability, migration/recovery discipline and verified test layers remain. |
| 2 — Identity, security and governance | **Partial** | Authenticated runtime boundary, workspace/venture scopes, policy/approval/budget/emergency-stop foundations and audit/event records exist. MFA/recovery/session administration and a complete per-tool authorization + budget + approval + audit enforcement gate remain. |
| 3 — Background runtime and durable framework | **Partial; active priority** | Durable queued runs, worker leases/heartbeat, interruption recovery, cancellation (PR #197) and bounded integrity-checked checkpoints (PR #198) are on `development`. Founder-authorized checkpoint resume is pending in PR #199. A complete supervised background lifecycle, workflow/dependency engine, approval waits, idempotent side-effect recovery, replayable outbox/cursors and verified desktop-detach/restart behavior remain. |
| 4 — Model Hub and conversational intelligence | **Partial foundation delivered** | Provider-neutral Model Hub, Ollama, consent-gated NVIDIA inference/catalogue, persistent conversations and specialist adapters exist. Streaming/cancellation/usage, complete provider adapters, model routing/fallback policy and fully verified provider management remain. |
| 5 — Founder experience | **Partial foundation delivered** | Portfolio/venture shell, central conversation, immersive JARVIS-style presence and deterministic in-app navigation exist. The complete live organization experience, real runtime-driven presence, contextual durable operation intake and founder-machine verification remain. |
| 6 — Agent execution platform | **Partial; not end-to-end** | Agent profiles/skills, founder-approved assignments, durable run records, worker lifecycle foundations, cancellation and checkpoints exist. The fail-closed tool broker, sandboxed tool execution, complete bounded harness, multi-agent/department coordination, artifacts/evidence pipeline and independent automated acceptance handoff remain. PR #199 adds a constrained resume path but is unverified and not merged. |
| 7 — Knowledge Universe | **Partial** | Source/document/chunk ingestion, lexical search, evidence-backed entities/claims, review and graph foundations exist. Full venture-scoped retrieval in agent runs, semantic retrieval evaluation, source versioning/connectors and complete graph UX remain. |
| 8 — Operations Universe | **Partial** | Canonical operation/task/run/event foundations and operational UI/graph work exist. Complete event-derived department/agent state, durable replay/cursors, dependencies, handoffs, as-of-time views and full workflow linkage remain. |
| 9 — Existing-venture pilot | **Not started as an accepted end-to-end proof** | Select an existing venture/workflow, execute a real scoped lifecycle and measure an accepted outcome. |
| 10 — Continuous intelligence / evolution | **Not started** | Provenance-backed learning, evaluation benchmarks, isolated experiments, reviewed promotion and rollback. |
| 11 — System Universe | **Deferred / proposed** | Real service/infrastructure inventory and telemetry first; not an immediate dependency. |
| 12 — Android, voice and private-platform hardening | **Not started end-to-end** | Android companion, local push-to-talk/STT/TTS/interruption, system telemetry, backups/restore, signed updates and operational readiness. JARVIS UI/presence foundations do not mean voice or computer control is implemented. |
| 13 — Conditional SaaS readiness | **Deferred** | Only after private product readiness and real venture proof, with explicit founder approval. |

### Immediate ordered work

1. Unblock CI runner allocation or establish an approved reproducible verification path; until then, do not describe tests as passing.
2. Finish review of PR #199, but do not merge it while its required tests remain unexecuted.
3. Complete Phase 3 recovery semantics: checkpoint-to-receipt consistency, idempotency, retry/approval-wait behavior, worker restart and desktop-detach verification.
4. Implement the fail-closed tool broker only after the full authorization, budget, emergency-stop, approval and audit path is proven.
5. Deliver the first bounded read-only repository inspection tool through that broker; then artifact/evidence capture and independent acceptance verification.
6. Connect scoped Knowledge retrieval to venture conversations and agent runs.
7. Finish event-derived Operations Universe and department/agent routing from canonical records.
8. Choose an existing-venture pilot and prove one complete objective-to-accepted-outcome workflow.
9. Resume JARVIS voice, system awareness and narrow computer-use work once the shared governed command/execution path is ready.

**Verification warning:** PRs #197 and #198 are merged, and their changes are present on `development`; that does not establish that the runtime suite, typecheck, Rust build or desktop build passed. The current Actions failure mode has been pre-runner allocation (runner ID 0, no job steps/logs), including on a `development` push. Record actual results only after execution.

---

> Live handoff snapshot. Recheck GitHub, open PRs and CI before relying on time-sensitive status.

**Last updated:** 2026-12-13
**Default branch:** main
**Latest implementation merge commit:** fb92cf0ed81d9f2b156dd5aa99d60e5b2138bc46
**Latest merged PR:** [#177 — Reconcile main and agent worker handoff](https://github.com/richard-mante/sidon/pull/177)
**Latest implementation PR:** [#175 — Add durable agent run queue records](https://github.com/richard-mante/sidon/pull/175)
**Recent implementation PR:** [#175 — Add durable agent run queue records](https://github.com/richard-mante/sidon/pull/175)
**Recent command implementation PR:** [#123 — Add explicit SIDON navigation commands](https://github.com/richard-mante/sidon/pull/123)
**Recent product direction PR:** [#122 — Define SIDON JARVIS presence and governed computer operation](https://github.com/richard-mante/sidon/pull/122)
**Recent documentation PR:** [#118 — Document SIDON's organization operating model and AI handoff](https://github.com/richard-mante/sidon/pull/118)
**Latest chat UX PR:** [#116 — Full-screen Jarvis chat workspace](https://github.com/richard-mante/sidon/pull/116)
**Canonical product north star:** [SIDON Organization Operating Model](../product/organization-operating-model.md)
**Accepted JARVIS experience:** [Presence, Voice, Computer Operation and Awareness](../product/jarvis-experience.md)
**Latest source-level implementation audit:** [Runtime and organization implementation reconciliation](../architecture/implementation-reconciliation.md)
**Mandatory AI handoff:** [AI-HANDOFF.md](AI-HANDOFF.md)

## Reconciled implementation state — 2026-12-13

This section supersedes older status snapshots below. Historical entries remain as a record of earlier implementation stages; they must not be read as the latest state.

**Main:** commit `fb9ff8c8e6bd060c85a42cfa6477377869df18c7`, the merge commit for PR #177, dated 2026-12-13 19:31 UTC. The latest implementation merge remains PR #175 at `fb92cf0ed81d9f2b156dd5aa99d60e5b2138bc46`.

### Implemented on main

- **Founder/JARVIS shell:** Tauri 2 + React desktop, authenticated native/runtime boundary, immersive central assistant, conversation dock, navigation and model selection. The full voice, computer-use and telemetry path is still incomplete.
- **Organization and venture foundation:** scoped organizations/ventures, operations and history, agent profiles/skills, procedure governance, policy/approval stores, budgets and emergency-stop records.
- **Agent assignment and run records:** durable, scope-checked proposals linked to classified operations, exact acceptance criteria and immutable agent profile versions; founder decisions and append-only assignment history; durable queued run records and append-only run events exposed through authenticated runtime and Tauri commands.
- **Workspace foundation:** canonical workspace registry/membership, personal workspaces, independent workspace selection, workspace-scoped conversations and tasks. Personal tasks support capture/list, audited edits, completion/reopen, archive/restore.
- **Personal Knowledge Universe:** scoped Markdown/plain-text ingestion and lexical search, private local Markdown vault export/synchronization, workspace-owned evidence graph, human review, exact cited-source passage inspection and credential-redacted knowledge retrieval in personal assistant replies.
- **Model Hub:** local Ollama and consent-gated NVIDIA chat/specialist integrations. No paid inference fallback is permitted.

### Important remaining gaps

- Agent assignment approval is not agent execution. Main does not yet have a durable run worker, execution lease/heartbeat, crash recovery, checkpoints, retries, cancellation, secure tool broker, artifact/evidence store or independent acceptance verifier.
- Budget, permission, approval and emergency-stop foundations exist, but they are not yet joined into a complete per-tool execution path. A worker must reserve budget and re-evaluate authorization immediately before every side effect.
- Organization-wide department identity/routing, agent handoffs, repository onboarding, event-derived Operations Universe, opportunity discovery and a complete autonomous venture lifecycle remain incomplete or disconnected.
- JARVIS push-to-talk, STT/TTS, interruption, runtime-driven listening/speaking/executing presence, external computer-use adapters and Linux telemetry remain incomplete.
- The full Knowledge Universe is not finished: personal lexical retrieval is connected to personal replies, but semantic retrieval, complete venture retrieval in agent runs, broader source connectors/versioning and a complete learning pipeline remain outstanding.

### Verification evidence

The push workflow run for PR #175's merge commit `fb92cf0ed81d9f2b156dd5aa99d60e5b2138bc46` is [#49150251017](https://github.com/richard-mante/sidon/actions/runs/49150251017). The push run for main commit `e05a8a711df38669500589d43436b74aafccb8a0` is [#49150356865](https://github.com/richard-mante/sidon/actions/runs/49150356865), and the documentation-only PR #177 run is [#49153724219](https://github.com/richard-mante/sidon/actions/runs/49153724219). All three runs failed in both runtime and desktop jobs; GitHub returned `steps: null` and no logs URL. The cause is unknown. No local Zorin frozen install, runtime tests, typecheck, desktop build, Rust checks or native visual review have been confirmed. Do not report them as passing.

### Current continuation sequence

1. Implement the durable, governed worker and recovery lifecycle tracked in [issue #176](https://github.com/richard-mante/sidon/issues/176), without enabling model/tool side effects prematurely.
2. Add atomic claims, lease/heartbeat/recovery, worker-side budget reservation, emergency-stop and permission/approval revalidation, cancellation and immutable run events.
3. Add the fail-closed tool broker and bounded read-only repository inspection as the first real execution capability.
4. Connect run evidence/artifacts to independent acceptance verification and operation outcomes.
5. Integrate scoped Knowledge retrieval into venture conversations and agent runs.
6. Build event-derived Operations Universe and department/agent routing on canonical records.

### Current working branch

PR #175 merged `feat/durable-agent-run-ledger` into main. It adds a durable, scope-checked queued-run record and append-only queue history for founder-approved assignments. Queue records are not execution: they do not reserve budget, start workers, acquire leases or invoke tools. Budget reservation must occur when a worker is ready to claim a run. Tests/builds have not been executed locally, and the PR Actions run failed without usable job logs.

## Accepted JARVIS experience and command operation

The founder has confirmed that SIDON must become a full JARVIS-style operating environment. The accepted target includes a living GPU particle presence, equal voice/text interaction, typed command execution, in-app navigation, bounded project/file operations, separately permissioned external desktop computer use, read-only Linux system awareness and one shared conversation/runtime. Push-to-talk is the initial voice mode; wake word/always-on capture remain off. Computer operation is not an unrestricted shell or generic click executor: commands are typed, scoped, policy-checked, visible, cancellable and audited. See [JARVIS Experience](../product/jarvis-experience.md) for the full contract and acceptance criteria.

**Current implementation remains partial:** PR #127 replaces the conventional conversation screen with a JARVIS cockpit. Its initial custom particle renderer is being replaced on branch `implementation/particle-morph-upstream-engine` with the actual MIT-licensed `mmdalipour/particle-morph` source engine, adapted for React 19 / React Three Fiber 9 and SIDON-controlled presence progress. That integration is not yet merged; the frozen pnpm lockfile still needs regeneration. The cockpit includes a voice console, but microphone capture, STT, TTS, playback, interruption and voice runtime integration are explicitly not implemented; the controls are marked unavailable. Presence still has only ready/thinking/unavailable semantic states, and these are not yet connected to voice or agent runtime events. No computer-use adapter or Linux telemetry service is connected. PR #123 adds a deterministic, allowlisted text-command resolver for explicit in-app navigation; this is the first narrow command-execution slice, not general computer control. See [JARVIS Interface Rebuild](../product/jarvis-interface-redesign.md).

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

## Current Jarvis experience (merged PR #97 and #116)

- ADR 0019 is implemented as the current experience direction: immersive particle presence, minimal navigation and equal voice/text interaction.
- The conversation-first home, compact navigation rail, Base UI + Animate UI desktop primitives and evidence-based particle states are merged to main.
- The particle presence currently reflects ready/thinking/unavailable states; it is not yet connected to real microphone capture, speech transcription, speech synthesis, audio-reactive playback or execution lifecycle signals.
- The conversation workspace recognizes explicit single-target navigation phrases (for example, “open Knowledge”, “go to Operations”, “show me Ventures”) and routes directly to registered SIDON pages without invoking inference. The composer remains available for these commands even when no model is configured or NVIDIA consent is absent. This initial command path is deterministic and allowlisted; arbitrary actions, compound commands and external computer control are not executed.
- Linux telemetry and resource-aware model scheduling are not implemented.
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

## Next implementation sequence — reoriented 2026-12-08

The organization operating model supersedes older immediate-priority sequencing. Work in small connected slices; preserve working foundations and avoid a large-bang rewrite.

1. **Reconcile and verify:** map code, SQLite schema/migrations, runtime routes, desktop routes, agent/task/operation/knowledge stores, dependencies and open PRs. Establish a real founder-machine baseline; record pass/fail/blocked/not-run.
2. **Canonical organization model:** reconcile existing records and define connected organization → venture → department → agent → assignment → run → workflow/event relationships. Do not create parallel tables or duplicate concepts.
3. **One real execution slice:** founder request → durable operation/workflow → bounded agent assignment → policy-authorized tool execution → evidence/artifact → independent validation → executive report. Complete governance, budget, approval, audit, emergency-stop and recovery gates before side effects.
4. **Knowledge-connected intelligence:** retrieve relevant scoped venture objectives, decisions, documents and source-backed claims in conversations and agent runs.
5. **Repository onboarding:** begin read-only with bounded folder/repository scan, project map, file/line provenance, architecture report, test inventory, personas/use cases and backlog. Tool discovery/installation (including optional Graphify) and command execution require separate sandbox and approval controls.
6. **Opportunity discovery and feasibility:** add explicitly scoped, scheduled and budgeted research, deduplicated evidence-backed opportunities, cross-functional feasibility assessments and CEO decision briefs.
7. **Unified organization experience:** connect executive chat, living organization activity, venture/department/agent drill-downs, agent workspaces, Knowledge Universe and Operations Universe to canonical records and runtime events.
8. **Continuous improvement:** measure outcomes and safely promote evaluated skills/procedures; later expand background operation, voice, Android and multi-venture automation.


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


## 2026-12-08 — Full JARVIS primary cockpit

- Reworked the main conversation route into a left navigation rail, large central upstream particle presence, and persistent right-side conversation panel.
- Moved the complete message thread, composer, provider/model selection and voice availability status into the right panel. The center is reserved for SIDON's living presence and contextual status.
- Added a hide/show conversation control so the presence can occupy the full stage; narrow layouts use a dismissible conversation overlay.
- Preserved existing conversation, venture scope, history, provider selection and local navigation handlers. Voice is visibly not connected; no fake capture/playback is presented.
- This is a primary-route UI implementation. Secondary route redesign, voice runtime, computer-use runtime and system-awareness runtime remain separate work.
- PR #130 (primary center-presence/right-conversation cockpit), PR #131 (shared JARVIS chrome across secondary routes), and PR #132 (persistent conversation dock across non-conversation workspaces) are merged to main. Merge commits: `a43ac3537703544be1b620b481d313e8ebb554a8`, `05014369ddc5467195c9e3bc7ed8e0746c2e6044`, and `73cf01232a5e18eba6ae65f8229b7b634e2d0097`. No GitHub Actions runs were returned; local install, typecheck, desktop build and visual review remain outstanding.


## 2026-12-08 — Unified JARVIS workspace chrome

- Updated the shared header for non-conversation routes to use the JARVIS visual language and expose a direct "Talk to SIDON" return action.
- Kept existing runtime health, venture selection, identity and sign-out behavior wired to their original handlers.
- Applied consistent JARVIS styling to secondary-route page headings and the workspace background. Individual route information architecture and richer contextual views remain future work.


## 2026-12-08 — Persistent JARVIS conversation dock

- Added a shared conversation dock to non-conversation routes, backed by the same root-owned conversation state and authenticated handlers as the full cockpit.
- The dock includes active messages, history search/selection, new conversation, provider/model selection, Enter-to-send and truthful voice-not-connected status.
- Added open/close behavior through the dock and shared workspace header; responsive layouts place the dock below route content on narrow screens.
- No parallel conversation store or backend behavior was introduced.
- Verification remains pending: local install, typecheck, desktop build and visual review have not been run in this environment.


## 2026-12-08 — Agents Universe registry increment

- Added searchable and filterable views over the existing venture-scoped agent registry, using persisted profile fields and lifecycle values.
- Added an agent profile inspector for mission, responsibilities, capability-reference counts, declared scope, learning objectives, budget policy reference and record timestamps.
- Template family is shown only when the persisted template reference resolves to a known library entry; otherwise profiles are marked Custom role. No department is inferred from arbitrary identifiers.
- Profile creation remains separate from activation, assignments, execution, tool grants, permissions and spending. The UI does not simulate agent runs.
- Product boundaries and follow-on work are documented in `docs/product/agents-universe.md`.


## 2026-12-08 — Governed agent assignment runtime foundation

- Added runtime persistence for venture/project-scoped agent assignment proposals and append-only assignment events.
- Proposals are bound to a classified operation with a procedure and exact acceptance criteria, an immutable agent profile version, inputs, dependencies, bounded tool/permission references and execution limits.
- Added idempotent proposal creation, founder-only approve/reject decisions, optimistic version checks, scope isolation and assignment history.
- Added SQLite migration 6 and runtime/store tests for persistence, idempotency, scope/criteria matching, capability reference bounds, founder decisions and immutable history.
- An approved proposal does not create a run, reserve budget, acquire an execution lease, activate an assignment or imply agent execution. Worker/harness, budget reservation, capability availability and verification controls are still required.
- Local typecheck, runtime test suite, Rust check and desktop build remain unverified in this environment.


## 2026-12-08 — Agent assignment workspace UI

- Connected the Agents route to the persisted assignment list and founder decision commands.
- Added a proposal form that selects a registered agent and a classified operation with a published procedure and acceptance criteria; it captures objective, input references, tool/permission subsets and explicit attempt, duration and cost limits.
- Added proposal inspection, approve/reject with a required reason, and a history view backed by append-only runtime events.
- Approved proposals are labelled as awaiting worker/runtime support. The UI does not imply that an agent is running or that a budget has been reserved.
- Local TypeScript, runtime tests, Rust check, desktop build and visual review remain outstanding.
