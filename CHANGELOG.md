## 2026-12-13 — Durable budget-reserved agent run queue

- Add workspace-scoped SQLite run records and append-only run events linked to approved agent assignments.
- Queueing is idempotent, restricted to the founder who approved the assignment, bounded by the assignment attempt limit and blocked by emergency stop. Budget reservation is deferred to worker acquisition so abandoned queue records cannot hold funds indefinitely.
- Expose scoped run listing and history through the authenticated runtime and Tauri bridge.
- Queued runs do not start workers, invoke models/tools, acquire leases or imply execution. Durable workers, leases, capability revalidation, tool brokering and independent verification remain outstanding.
- Add runtime tests for approval, authorization, idempotency, attempt limits, emergency stop, budget rollback and migration schema. Tests and builds have not yet been executed in this environment.

## 2026-12-08 — Navigation implementation state reconciled (PR #125)

- Update the canonical state to distinguish the merged allowlisted SIDON route-navigation command from general natural-language action planning and external computer control.
- Record the Actions run evidence accurately; CI jobs failed without returned steps/logs, and no local tests/builds are claimed.

## 2026-12-08 — Navigation command composer and continuity (PR #124)

- Keep the conversation composer available for recognized route commands even when no inference model is configured; recognized navigation bypasses model and NVIDIA cloud-consent gating only for the allowlisted route action.
- Label recognized commands with an explicit Open action and retain existing model/consent requirements for ordinary conversation messages.
- Expand route coverage for Portfolio/Ventures and update the canonical implementation state. Tests remain authored but not executed.

## 2026-12-08 — Explicit SIDON navigation commands (PR #123)

- Add a deterministic allowlisted resolver for explicit navigation phrases to Portfolio, conversations, Work, Operations, Knowledge, Agents, Procedures, Approvals, Model Hub and Access & Identity.
- Execute recognized navigation directly through the existing router without model inference or hosted-provider consent; unsupported, ambiguous and compound commands remain ordinary conversation input.
- Add route-resolution tests and include desktop tests in the root test command. Tests have not yet been executed in this environment.

## 2026-12-08 — JARVIS experience and computer operation direction

- Accept the full JARVIS-style operating environment: living GPU presence, shared voice/text context, command execution, native navigation, scoped project/file access, governed external desktop control and read-only Linux system awareness.
- Define push-to-talk as the initial voice mode; wake word and always-on capture remain disabled pending a separate founder decision.
- Require typed action plans, explicit scopes/capability grants, risk-based approvals, visible execution, cancellation, audit and independent verification. No unrestricted shell or generic click executor.
- Define the runtime-driven presence states, local STT/TTS and interruption path, telemetry provenance and resource-aware scheduling requirements.
- Source inspection only; no local tests, typecheck, build, Rust checks, hardware metrics or visual/end-to-end verification were run.

## 2026-12-08 — Agent assignment and run domain contracts

- Add scoped, versioned assignment and run contracts, bounded execution limits, dependencies, acceptance criteria, capability/permission references and event envelopes.
- Add pure assignment/run lifecycle state machines requiring founder decisions, prerequisites, budget, leases, approvals, independent verification and explicit cancellation.
- Add domain tests for guarded success and denied unsafe transitions.
- This is not yet a persisted or executable agent runtime; no local tests or typecheck were run.

## 2026-12-08 — Organization runtime implementation reconciliation

- Inspected current organization, venture, operation, task, agent/skill, procedure, policy/approval, conversation, Knowledge, runtime IPC and desktop surfaces.
- Confirmed existing foundations and documented the missing links: departments, durable assignments/runs, governed tool broker, artifact/evidence, independent validation and Knowledge context assembly.
- Established a narrow first vertical slice and explicit non-goals; no duplicate task/operation model and no unrestricted side effects.
- Source inspection only; no local tests, typecheck, build, Rust check or visual review ran.

## 2026-12-08 — SIDON organization model and AI continuity handoff

- Establish the founder-confirmed north star: one conversational executive interface for a real AI-operated organization coordinating multiple independent software ventures.
- Specify departments, agents, venture lifecycle, feasibility, personas/use cases, repository onboarding, agent workspaces, Knowledge/Operations relationship and controlled autonomy.
- Add a self-contained AI handoff contract so new assistants can continue without chat history.
- Record the standing instruction to merge reviewed, safe PRs by default; merge status remains distinct from test/build verification.
- PR #117 merged: runtime-owned SIDON identity and active venture context are injected into Ollama and NVIDIA inference. Local checks remain unverified.

## 2026-12-07 — Knowledge claim authoring

- Add scoped document summaries to the runtime/native API, preserving source license and usage metadata.
- Add entity creation and evidence-backed claim authoring to the Knowledge graph workspace.
- Require claims to cite an exact excerpt from a selected source chunk; claims remain proposed until a human reviews them.

## 2026-12-07 — Knowledge graph workspace

- Add a graph view to the Knowledge workspace using persisted venture entities and only human-accepted graph edges.
- Add keyboard-accessible entity/edge selection, claims list, evidence inspection and human review actions.
- Keep the graph grounded in source-backed records; no mock nodes, inferred edges or paid model calls.

## 2026-12-07 — Knowledge graph provenance foundation

- Add migration 5 for scoped entities, immutable claims, source-chunk evidence and append-only human review history.
- Require exact evidence excerpts and offsets from same-venture documents before a claim can be created.
- Expose entity/claim create/list, human review and accepted-edge graph query operations through authenticated runtime and native Tauri commands.
- Graph edges are derived only from the latest human-accepted entity-to-entity claims; no AI-generated claims are auto-promoted.

## 2026-12-07 — Knowledge source library

- Connect the Knowledge workspace to the existing authenticated source-list command.
- Show source provenance metadata and document counts for the active venture, with refresh after ingestion and scope-change isolation.

## 2026-12-07 — Knowledge source ingestion UI

- Add a compact private-note editor and Markdown / text import action to the Knowledge workspace.
- Save imported content through the existing authenticated native ingestion command with venture scope and explicit internal/private source metadata.
- Enforce the current 8,000-character document limit in the UI and keep external-source licensing workflows out of this initial internal-note path.

## 2026-12-07 — Knowledge Universe search workspace

- Add a dedicated Knowledge route to SIDON's minimal navigation and connect it to the authenticated native full-text search command.
- Keep search results source-backed and venture-scoped; display safe text snippets with highlighted matched terms.
- Clearly distinguish the shipped lexical search from the still-planned semantic retrieval and interactive graph.

## 2026-12-07 — Knowledge Universe full-text search

- Add SQLite migration 4 with an FTS5 external-content index over canonical immutable knowledge chunks.
- Add scoped lexical search with tokenized literal queries, BM25 ranking, bounded results and text-only highlighted snippets.
- Expose authenticated runtime search and a native Tauri command; enforce venture scope before executing the search.
- Keep lexical search independent of embeddings or hosted inference, consistent with the free-model-only decision.

## 2026-12-07 — Free-model-only policy and local voice contracts

- Accept ADR 0021: no paid model APIs, subscriptions, usage-based inference or paid fallback; hosted endpoints are eligible only while their exact access terms remain explicitly free.
- Add provider-neutral local STT/TTS contracts with separate model/runtime license metadata, bounded mono 16 kHz WAV input, cancellation-aware provider interfaces and a registry that rejects hosted or paid providers.
- Keep whisper.cpp and Kokoro 82M as unselected benchmark candidates. No speech engine, model weights or voice assets are downloaded or bundled by this change.
- Record that the first voice pipeline is local-only and push-to-talk; no hosted audio processing, wake word or background capture.

# Changelog

## 2026-12-07 — Local voice provider research snapshot

- Evaluate whisper.cpp for local STT, Kokoro 82M ONNX for local TTS and Piper as an alternative, including implementation/weight licensing distinctions and memory footprints.
- Keep provider selection open pending benchmarks on the founder's Linux hardware and real Ghanaian English recordings.
- Define the first push-to-talk implementation boundary: local transcription and speech output share the existing authenticated conversation path; no wake word or default raw-audio retention.

## 2026-12-07 — Knowledge Universe ingestion merged (PR #94)

- Merge the first local-only source/document/chunk ingestion slice to main, including SQLite migration 3, scoped immutable records, idempotent bounded ingestion, runtime authorization and native Tauri commands.
- Tests were authored but not executed successfully in the available CI environment; local Zorin verification remains required.

## 2026-12-07 — NVIDIA Background Noise Removal merged (PR #92)

- Merge NVIDIA BNR gRPC support with bounded PCM16 mono WAV handling, explicit cloud consent, founder-only native invocation, private artifacts and lock-free runtime request contexts.
- The voice capture UI is not yet connected to the BNR command; no live NVIDIA call or local Zorin verification is claimed.

## 2026-12-07 — Jarvis home and Base UI foundation merged (PR #97)

- Merge the conversation-first assistant home, compact navigation, particle presence foundation and Base UI + Animate UI desktop primitives.
- Local build, tests, Rust checks and visual review remain unverified.

## 2026-12-07 — Jarvis particle presence and minimal navigation (PR #97)

- Record the founder's approved immersive / minimal / voice-and-text design decisions in ADR 0019.
- Replace the initial decorative orb and orbital rings with a canvas particle formation that changes its motion/shape treatment for ready, thinking and unavailable states; respect reduced-motion settings.
- Replace the full-width venture sidebar with a compact icon-led rail with accessible names and venture context.
- GitHub Actions returned failed jobs with no allocated steps; no source checks ran. Local and visual verification remain outstanding.


## 2026-12-07 — Jarvis-like SIDON presence foundation

- Establish SIDON's persistent, conversational AI presence as the experience north star; define explicit push-to-talk as the first voice milestone and defer wake-word activation until privacy and lifecycle controls are proven.
- Add an ambient assistant presence visual to the venture conversation workspace. Its configured, thinking and unavailable states are derived from the selected provider/model configuration and actual in-flight inference state; it does not imply always-on listening or autonomous execution.
- Document shared-intelligence boundaries, truthful presence states, proactive awareness requirements and the separation between conversation, durable execution and authorization.
- Reconcile the current-state record with merged PRs #95 and #96; record that Base UI migration and founder-machine verification remain outstanding.
- No local tests, typecheck, desktop build, Rust checks or visual review were run for this branch.

## 2026-12-07 — Reconcile project entry points after NVIDIA endpoint verification

- Refresh README and AI start instructions so they no longer describe SIDON as an early Phase 0 spike or claim model calls are absent.
- Replace the stale continuity snapshot with the inspected PR #90 state, current NVIDIA readiness counts, explicit implementation gaps and a dependency-aware next sequence.
- Align the roadmap and implementation plan with delivered Portfolio/Venture, conversation, inference and specialist-model slices.
- Record the latest failed push workflow without inferring whether its cause is runner allocation or a source/test failure.
- Keep overlapping open PRs #84 and #85 for selective review; do not merge duplicate implementation.
- Documentation-only change. No application tests, desktop build, Rust check or local Zorin visual verification were run.


## 2026-12-07 — Nemotron 3.5 Rerank 1B

- Add the verified NVIDIA Nemotron 3.5 Rerank 1B endpoint alongside the existing 8B reranker.
- Route the 1B and 8B models to their distinct hosted retrieval endpoints using the shared request validation, key handling and ranking response contract.
- Update the 37-entry model catalogue and readiness tests; fourteen specialist endpoints remain pending verification.

## 2026-12-07 — NVIDIA Nemotron 3.5 Rerank 1B

- Verify and connect the hosted Nemotron 3.5 Rerank 1B endpoint alongside the existing Rerank 8B adapter.
- Route each model ID to its exact documented NVIDIA retrieval endpoint and retain the shared bounded-input, response-validation, credential and safe-error handling.
- Update the 37-entry catalogue and Model Hub readiness counts; both rerankers remain distinct choices with separate suitability notes.

## 2026-12-07 — NVIDIA Kumo structured prediction adapters

- Add Kumo Tabular and Kumo Relational hosted prediction adapters using the documented structured-data prediction endpoints.
- Validate model-family envelopes, explicit table schemas, array-form rows, relationship structures, bounded payload sizes and ordered prediction results.
- Expose both operations through authenticated runtime and founder-only native commands with explicit cloud consent and keyring-backed credentials.
- Complete adapters for all eleven specialist entries whose API references were verified in the NVIDIA catalogue; fifteen additional specialist entries remain pending API verification and four remain catalogue-only.

## 2026-12-07 — NVIDIA document, vision and safety adapters

- Add Nemotron 3.5 Parse for one rendered PNG/JPEG document page per explicit-consent request, returning structured Markdown/layout output.
- Add PaliGemma image question-answering for one validated inline PNG/JPEG image and a founder-provided prompt.
- Add Nemotron 3.5 Content Safety classification with parsed user/response safety labels and categories; classification remains advisory and does not automatically block work.
- Expose all three tasks through authenticated runtime operations and founder-only native commands with explicit cloud consent and keyring-backed credentials.
- Validate image data URLs and PNG/JPEG signatures, cap image payloads, bound prompts and outputs, and add provider/runtime tests.
- Update the Model Hub to show nine of eleven verified specialist entries with connected adapters; Kumo Tabular and Kumo Relational remain outstanding.

## 2026-12-07 — NVIDIA specialist retrieval adapters

- Add three verified multimodal chat models (Kimi K3.1 Pro, Mistral Large 4 and MiniMax M3.1 Flash) to the NVIDIA conversation model selector, using their verified chat-completions route for text turns.
- Add hosted Nemotron 3.5 Embed 1B/8B adapters with explicit `query`/`passage` modes, ordered vector validation and bounded batch sizes.
- Add hosted Nemotron 3.5 Rerank 8B with bounded candidate passages and validated relevance logits.
- Expose retrieval operations through the authenticated runtime and founder-only native commands; require explicit cloud consent for every hosted operation and retrieve credentials from Linux Secret Service.
- Update Model Hub readiness counts to distinguish verified catalogue APIs from adapters actually connected in SIDON.
- Document that the remaining verified document parsing, PaliGemma vision, Kumo structured-prediction and content-safety models still need task-specific integration.

## 2026-12-07 — NVIDIA NIM conversation inference

- Add a NVIDIA chat-completions adapter restricted to the seven model IDs with verified LLM API references in the shared catalogue.
- Route Ollama and NVIDIA through the provider-neutral model gateway; no automatic provider fallback is permitted.
- Retrieve NVIDIA credentials from Linux Secret Service in the native host and pass them ephemerally to the authenticated runtime for a single request; never expose them to renderer code, prompts, logs or SQLite.
- Require founder authorization and an explicit per-message acknowledgement before sending recent conversation history to NVIDIA.
- Add a hosted provider mode in the Conversations workspace with model-specific suitability notes and visible cloud-transfer disclosure.
- Add adapter and gateway tests for model allowlisting, credential validation, provider routing, quota/rate-limit errors and safe diagnostics.
- NVIDIA specialist endpoints, streaming, model downloads and other hosted providers remain future work.

## 2026-12-07 — Local Ollama conversation inference

- Add a provider-neutral runtime model gateway with a first Ollama adapter.
- Verify that the requested model is installed locally before inference; only call the loopback Ollama `/api/chat` endpoint and never silently fall back to a cloud provider.
- Add bounded, non-streaming local generation with a 32,000-character conversation context, a 1,024-token output cap, response validation and safe timeout/error diagnostics.
- Add trusted conversation reply persistence: only the authenticated author of a founder message can request its reply, and the runtime—not the renderer—creates the assistant message attribution.
- Add a dedicated Conversations workspace with persistent threads, installed local model selection, message history and a local-only status indicator.
- Streaming, model downloads/pull progress, NVIDIA chat inference and department/agent execution remain future work.

## 2026-12-07 — Persistent scoped conversation foundation

- Add versioned SQLite migration for venture-scoped conversations and append-only message history.
- Add native Tauri commands and authenticated runtime operations to create/list/get conversations and create/list messages.
- Bind message authorship to the authenticated runtime principal; renderer cannot submit assistant/agent/system roles or authors.
- Add idempotency, scope checks, inaccessible-conversation concealment, database immutability triggers and persistence/security tests.
- This slice provides durable conversation storage only; model inference, assistant responses, streaming, tool calls and department routing are not yet enabled.

## 2026-12-07 — Shared NVIDIA model registry and API readiness metadata

- Move the 37-entry NVIDIA free-endpoint catalogue into the shared contracts package so runtime, agents and desktop UI use one source of truth.
- Add integration readiness states, typed specialist operation tags, exact provider model IDs and API-reference provenance where verified.
- Verify seven chat-completions model identifiers against NVIDIA's official LLM API reference; keep 23 specialist adapters pending and seven entries catalogue-only rather than inventing endpoint IDs.
- Add runtime tests for catalogue completeness, unique IDs and API metadata integrity.
- Update the Model Hub UI to distinguish verified chat APIs from specialist adapters still awaiting endpoint verification.
- No local tests/typecheck/build were run in this environment.

## 2026-12-07 — NVIDIA credential storage and hosted connection probe

- Add founder-only NVIDIA API-key management through the Linux desktop Secret Service using libsecret-tools; keys are not stored in SQLite or returned to the renderer.
- Add secure credential presence, replace and remove commands.
- Add an explicit one-token NVIDIA NIM probe against the documented chat-completions endpoint using a small known model; this verifies one model's access and consumes a small amount of endpoint quota.
- Add Model Hub controls for saving, testing and removing the NVIDIA key, with keyring status and clear setup guidance.
- Clarify NVIDIA Developer Program endpoints are for prototyping/research/development/testing; production use requires an NVIDIA AI Enterprise license.
- Windows/macOS keychain adapters, actual NVIDIA conversation inference, specialist endpoint adapters, Ollama generation/pulling and durable provider connection records remain future work.
- No local Rust check, runtime tests, desktop build or native visual verification were run in this environment.

## 2026-12-07 — Model Hub entry and local Ollama discovery

- Add the Model Hub navigation and a searchable NVIDIA catalogue view containing all 37 Free Endpoint entries with publisher, access label and workload guidance.
- Add a local Ollama provider adapter for version checks and installed-model discovery through the loopback default endpoint only.
- Expose authenticated runtime and Tauri commands for Ollama status and model inventory; reject caller-supplied endpoints.
- Bound provider requests with timeouts, response-size limits, JSON validation and sanitized diagnostics.
- Model capabilities are deliberately marked unprobed; discovery does not guess tool-calling or model-task support.
- NVIDIA API credentials, live NIM inference, Ollama model pulling and chat generation are not implemented in this slice.
- Authored runtime/provider tests; local test/typecheck/build/native visual verification remains pending.

## 2026-12-07 — Model Hub domain contracts and routing foundation

- Add provider-neutral schemas for provider connections, model metadata, capabilities, modalities, model profiles, task assignments and routing policies.
- Add privacy-aware task routing that checks connection state, model capabilities and local-only/cloud-allowed data policy.
- Refuse to guess when multiple models are eligible; fallback candidates are exposed only after a founder-preferred model is selected and fallback is explicitly enabled.
- Reject API-key values in provider-connection creation payloads; credential values are intentionally outside the renderer/runtime domain contract.
- Add tests for local-only isolation, capability matching, explicit selection and provider connection boundaries.
- This slice defines contracts and routing only. It does not yet connect Ollama/NVIDIA APIs, persist provider connections or execute inference.
- No local typecheck, tests or build were run in this environment.

## 2026-12-07 — Operation history inspector

- Add a venture-scoped operation inspector to the Operations view.
- Load the operation's append-only event and transition history from the authenticated runtime.
- Show persisted status changes, reasons, actor attribution and timestamps; do not imply that registered work has executed.
- Reuse the existing operations.history runtime contract and scope enforcement.
- No local typecheck, tests, desktop build or native visual verification were run.

## 2026-12-07 — Conversational venture setup

- Replace the multi-field venture creation form with a short guided conversation and contextual name input.
- Generate and preview the venture identifier automatically; only request organization selection when multiple organizations exist.
- Preserve founder-only creation and runtime-side authorization.
- This is guided intake, not model-driven chat. Full conversational intelligence remains a later runtime capability.
- No local tests, typecheck, desktop build or native visual verification were run.

## 2026-12-07 — Portfolio and Venture Environment vertical slice

- Make SIDON Portfolio the authenticated entry route.
- Replace the old workspace listing with a venture portfolio built from real accessible scope records.
- Add founder-only venture creation within an existing organization using the existing runtime command and scope checks.
- Add a venture environment overview with truthful counts for registered operations, agent profiles and persisted tasks.
- Add a natural-language request intake that registers a scoped operation and explicitly reports that agent execution is not yet enabled.
- Reorganize navigation around Portfolio, Venture and Governance.
- Use Tailwind utilities and existing Hugeicons/shadcn components without new dependencies.
- Native visual verification and local tests remain pending; GitHub Actions jobs failed before execution steps were allocated.

## 2026-12-07 — Founder experience and conversational product reset

- Accepted ADR 0017: SIDON is an immersive, graph-driven and conversational operating environment, beginning with a portfolio of ventures and coherent venture environments.
- Added the authoritative Founder Experience Architecture covering portfolio, venture, department and agent spaces; connected Knowledge and Operations Universes; contextual conversational inputs; visual design doctrine; accessibility; trust boundaries; and acceptance criteria.
- Aligned root and detailed product vision, product strategy, system architecture, multi-venture architecture and agent workforce documentation.
- Connected Knowledge Universe and Operations Universe to the unified venture experience while preserving their separate canonical models.
- Reordered the project-wide blueprint and replaced the conflicting roadmap sequence so the founder experience is built progressively alongside trusted runtime capabilities.
- Reconciled desktop UI and task-interaction ADRs with the current motion implementation and the new overarching experience decision.
- Refreshed README, AI handoff, continuity snapshot and session log.
- Documentation-only change. No application source, tests, typecheck, build or native visual verification were performed.

## 2026-12-07 — Phase 0 toolchain and verification guidance

- Aligned the Phase 0 guide and GitHub Actions with the repository-pinned pnpm 12.26.0 and frozen-lockfile installation.
- Added `pkg-config` to Tauri Linux prerequisites and clarified browser-only versus native desktop development commands.
- Marked the Phase 0 implementation as present while keeping acceptance verification explicitly outstanding.
- No application tests or builds were run for this correction.
- PR #39 was squash-merged to `main` as `39ec6c1e92e41d8bc31a1dcbc0a8524fbb83107b`.


## 2026-12-07 — Project-wide implementation blueprint

- Added the founder-approved project-wide implementation blueprint, with 13 ordered phases, cross-cutting dependencies, delivery procedure, immediate backlog and explicit deferrals.
- Recorded ADR 0014: background-capable user-scoped runtime, desktop close as UI detach, and approval-based autonomy for consequential actions.
- Confirmed the first real pilot will use an existing venture; the specific venture and workflow remain open until an inventory is completed.
- Updated project entry points and continuity handoff. Documentation-only change; no application build or tests were run.

## 2026-12-07 — Knowledge Universe architecture

- Accepted Knowledge Universe as a first-class SIDON capability: an Obsidian-compatible Markdown source vault, canonical provenance-aware records, explicit evidence-backed graph, replaceable semantic indexes and interactive graph exploration.
- Added ADR 0012 and dedicated architecture/implementation documentation.
- Added a foundational Knowledge Universe workstream and roadmap exit criteria covering ingestion, provenance, scope isolation, graph traversal, vector evaluation, harness retrieval and desktop/mobile experience.
- Kept graph/vector technologies open; no graph database, Qdrant, Redis or Obsidian runtime dependency is introduced by this decision.
- Documentation-only change; no application code, builds or tests were run.


## 2026-12-03
- Hardened Phase 0 runtime startup cleanup and expanded protocol/idempotency/task-list integration coverage.
- Updated continuity records with the latest PR state and diagnosed the Actions jobs failing before runner assignment; CI remains unverified.
- Opened draft PR #3 for the Phase 0 desktop/runtime implementation.
- Started Phase 0 desktop/runtime implementation on implementation/phase-0-runtime-v1: Tauri shell, React workspace, Rust runtime supervisor, authenticated Unix socket, Node/TypeScript runtime, SQLite task queue, runtime tests, Linux CI and local test guide.
- Added per-launch capability delivery over an inherited private socket pair and restrictive runtime data/socket permissions.
- Merged PR #2, establishing the technical evaluation plan, runtime trust boundary, Phase 0 implementation proof, open technology ADR and durable AI continuity system.
- Reviewed the technical foundation and continuity documentation; refreshed the AI handoff, current-state snapshot and session log with verified review findings and next steps.
- Added an AI handoff entry point, canonical current-state snapshot, continuity protocol and dated session log so new assistants can resume work from the repository.
- Established SIDON as the working project identity.
- Created the initial documentation baseline covering vision, lifecycle, architecture, agent harness, integrations, governance, adaptive intelligence, roadmap, and open questions.
- Kept technology and deployment choices provisional pending research and explicit decisions.

## 2026-12-05
- Documented the SIDON Operating Framework: operation lifecycle/state machine, universal operation contract, procedure governance, role separation, QA/evidence, exception/recovery and audit/performance.
- Documented the Agent Skills and Continuous Learning system: capability profiles, versioned skill assets, evaluation, experience capture, controlled promotion/rollback and scoped shared learning.
- Updated roadmap and implementation sequencing to make these enforcement foundations prerequisites to broad agent/model execution.
- Corrected the AI handoff's stale reference to the old Phase 0 implementation branch.

## 2026-12-05
- Added the first typed operation and agent-capability contract slice using Zod: operation intake/records/transitions, risk/state enums, exact-payload approval references, evidence references, agent profiles, versioned skills and skill evaluation results.
- Added runtime test coverage for scope validation, required procedure/acceptance criteria, approval attribution/digest, transition metadata, skill provenance and permission/skill separation.
- Added an architecture note clarifying that these schemas are contracts only; persistence, transition enforcement, policy and registries remain future implementation work.

## 2026-12-05
- Added the first pure operation transition evaluator in the new @sidon/domain package, including legal state edges, optimistic version/source-state checks and required guards for ready, running, completed and partial-completion transitions.
- Added transition unit tests and updated the root test command to run domain tests before runtime tests.

## 2026-12-05
- Added SQLite-backed operation intake, classification, retrieval, scoped listing and state-transition persistence.
- Added append-only operation transition/event history, optimistic concurrency and idempotent operation intake.
- Added runtime repository tests for replay/conflict behavior, classification, legal transitions, guards, venture scoping and append-only audit history.

## 2026-12-05
- Added skill and agent lifecycle domain rules: skill promotion gates for evaluation, independent review, provenance, dependency compatibility and advanced-skill human approval; agent activation requires evaluation and authorization.
- Added unit tests for prohibited lifecycle jumps, promotion gates and terminal states.

## 2026-12-05
- Added persistent skill-version, skill-evaluation, agent-profile and skill-assignment registries with append-only lifecycle histories and immutable version records.
- Added registry validation for evaluation-suite compatibility, independent skill evaluation/review, published-skill-only agent assignments and guarded agent activation.
- Runtime startup now initializes the agent/skill registry schema; added registry integration tests.

## 2026-12-05
- Hardened skill registry governance by recording skill authorship and rejecting self-evaluation/self-approval.
- Scoped agent lifecycle events to immutable profile versions so a proposed profile revision cannot reset the active version's lifecycle.

## 2026-12-05
- Added organization-scoped, immutable procedure versions with append-only review and lifecycle histories.
- Added independent author/reviewer/approver separation, mandatory security review for high/critical SOPs and human approval before publication.
- Connected operation classification to the Procedure Registry; operations must pin a published/monitored SOP valid for their risk class and include its mandatory acceptance criteria.
- Added procedure registry and operation/SOP integration tests.

## 2026-12-05
- Added deny-by-default policy evaluation for exact subject/scope/action/tool/environment grants, risk ceilings, explicit deny precedence, emergency-stop and budget gates, and exact-payload approval.
- Added immutable permission grant versions, grant revocation history, immutable approval requests and append-only approval decisions/revocations.
- Added authenticated actor binding for grant issuance, revocation, approval requests and founder decisions; new grant versions supersede previous active versions.
- Added pure policy and SQLite policy-store regression tests plus policy-engine documentation.

## 2026-12-05
- Added policy contracts and deny-by-default evaluation for scoped grants, risk ceilings, explicit deny precedence, consequential approvals and exact-payload founder confirmation.
- Added SQLite grant and approval persistence with immutable versions/requests and append-only lifecycle events.
- Bound policy mutations to authenticated actor identities, added grant version supersession, requester-bound approvals and revocation of pending/approved actions.
- Added policy engine and persistence regression tests.

## 2026-12-05
- Refreshed the AI handoff and current-state snapshot after PR #15 merged the deny-by-default policy and approval engine.
- Recorded the verified boundary: operation, procedure, skill, agent and policy persistence are internal modules; authenticated runtime APIs, trusted budgets/emergency stop, tool broker, workflow orchestration and founder UI remain outstanding.
- Recorded the latest inspected Actions run as unverified because both jobs failed without executed steps/logs; no local test/build pass is claimed.

## 2026-12-05
- Added versioned budgets across organization, venture, workflow, agent-run and model-call scopes; atomic multi-scope reservations, settlement and release; and append-only reservation history.
- Added founder-controlled organization/venture emergency stop and resume controls and bound policy evaluation to persisted budget availability and emergency state.
- Budget revisions preserve scope, period and currency; new periods require new IDs. Non-zero actions without a matching budget or with currency mismatch fail closed.


## 2026-12-05
- Added a host-derived, immutable founder runtime principal after successful native-host capability authentication; each authenticated socket connection receives a distinct session ID.
- Derived Phase 0 task organization/venture scope from that principal rather than hardcoded SQL values, and scoped task listing to the principal's trusted scope.
- Made task-create and task-list schemas strict so renderer-supplied organization/venture claims are rejected instead of silently stripped.
- Added principal immutability/session tests and IPC tests for rejected caller-controlled scope fields. Tests have not been executed in this environment.


## 2026-12-05
- Added persistent organization and venture registries with immutable records, unique workspace/venture slugs, idempotent founder bootstrap and append-only scope membership events.
- Added organization-wide and venture-specific membership grants/revocations; explicit venture revocation overrides organization-wide access, and venture-specific grants can authorize limited access.
- Resolved the authenticated founder principal's default venture from persisted membership; task create/list now validate requested scope and scope their database queries.
- Added founder-only runtime commands to create organizations and ventures, list accessible scopes, and administer memberships. Membership event timestamps are generated by the runtime, not accepted from request payloads.
- Added a composite organization/venture foreign key for task records and a transactional legacy-table migration that preserves existing task rows.
- Added registry, membership, founder-lockout, scope-isolation, task-migration and cross-scope idempotency tests. Tests have not been executed locally.


## 2026-12-05
- Exposed accessible venture scopes, scope-aware task listing/creation, and atomic workspace-plus-first-venture creation through the Tauri command bridge.
- Added a founder desktop workspace/venture selector and a creation form for a new workspace with its first venture.
- Added labels for accessible ventures and scoped the visible task queue to the currently selected venture.
- Added stale-refresh protection so delayed responses cannot overwrite the latest selected venture's task list.
- Updated the desktop styling for responsive scope selection and workspace creation. Desktop build and Rust checks have not been executed in this environment.


## 2026-12-05
- Added scoped operation intake/list/get/history commands with actor identity and timestamps derived from the authenticated runtime principal.
- Added SOP-gated classification and restricted manual transitions; direct state changes into classified/planning/ready/running/completed are rejected unless a governed workflow supplies trusted controls.
- Added append-only operation event history to the runtime API and project-specific operation listing.
- Exposed operation commands through Tauri and added a founder UI for operation intake, scoped listing and cancellation of received operations.
- Added atomic scope authorization around task and operation reads/writes, and SQLite triggers enforcing that operation scopes reference an existing venture.
- Added tests for actor spoofing, timestamp spoofing, SOP enforcement, safe transitions, operation event history, project filtering and cross-workspace isolation. Tests have not run locally.


## 2026-12-05 — Procedure governance hardening
- Enforced separation of duties at publication in the procedure lifecycle store: neither the original procedure author nor its independent reviewer may publish that version, even when a trusted human-approval guard is supplied.
- Added registry tests proving author/reviewer publication denial and successful publication only by a distinct publisher when the trusted approval guard is present.
- Added desktop procedure lifecycle and review history with evidence references and findings. The current single-founder installation cannot complete independent review/approval, and no renderer-callable publication shortcut is exposed.
- Tests, desktop build and Rust checks have not been executed locally. GitHub Actions runner execution remains unverified.

## 2026-12-05
- Added Procedure Registry command schemas that derive organization scope, author/reviewer identity, lifecycle actor and timestamps from the authenticated runtime principal.
- Added immutable SOP draft creation with server-generated SHA-256 content digests, organization integrity triggers, listing, retrieval, review history and lifecycle event history.
- Added Tauri commands for procedure creation, listing, retrieval, review recording, lifecycle transitions and history.
- Added a founder desktop SOP authoring form, lifecycle/history display and rejection controls.
- Preserved separation of duties: authors cannot review or approve their own versions; lifecycle publication remains blocked because a trusted native approval path and independent reviewer/approver identities are not yet integrated.
- Added tests for immutable versions, organization integrity, history, author spoofing, self-review/self-approval and publication gating. Tests have not run locally.


## 2026-12-05 — Multi-principal identity and session implementation (merged in PR #25)
- Added one-time founder bootstrap and human identity contracts with normalized email and 12–128 character passwords.
- Added scrypt password hashing, append-only identity/session/login history, 256-bit session tokens stored only as SHA-256 digests, 12-hour expiry, logout revocation and per-email login throttling.
- Bound every privileged IPC connection to both the native-host launch capability and an authenticated session token; unauthenticated connections can only check health, bootstrap once or sign in.
- Added founder-only human identity provisioning with initial membership in the selected venture; human identities cannot administer workspaces, memberships or identities.
- Added authenticated desktop bootstrap/sign-in/sign-out, identity provisioning and account listing. Added independent procedure review and approval actions; publication remains blocked pending trusted exact-payload approval.
- Added tests for bootstrap, login, session revocation, rate limiting, actor/scope isolation and independent author/reviewer/approver sessions. Tests and builds have not run locally.
- PR #25 was squash-merged as `f985fd8ce31bd22c6a5d5fe0939b6e71909edf65`. GitHub Actions still failed before source steps; tests and builds remain unverified.


## 2026-12-05 — Post-identity continuity refresh
- Recorded PR #26 as merged and refreshed the main commit, PR ledger, implementation boundary and verification evidence.
- Reordered next steps around identity lifecycle, fine-grained permissions and trusted exact-payload procedure publication approval.


## 2026-12-05 — Founder-controlled identity suspension

- Added founder-only suspension/reactivation for provisioned human identities with append-only status events.
- Suspending an identity atomically revokes all active sessions; reactivation requires a fresh sign-in and never restores old sessions.
- Protected the local founder identity from this account-status operation and added runtime, Tauri, desktop and persistence test coverage.
- Tests and builds remain unexecuted in this environment; CI runner allocation has not yet produced job steps.


## 2026-12-05 — Domain package boundary cleanup

- Removed the duplicate policy barrel export from `@sidon/domain`.
- Added explicit package subpath exports for the existing agent-capabilities and procedures modules.
- PR #28 was squash-merged as `4730ae8c0cbf90452d8a2e78914a7b19cfae871f`.

## 2026-12-05 — Post-suspension continuity refresh

- Recorded PRs #28 and #29 and updated the main commit, PR ledger, implementation boundary and verification status.
- The next identity priorities are credential reset/rotation, MFA/device-session controls and fine-grained reviewer/approver grants; trusted exact-payload procedure publication approval remains a separate gate.


## 2026-12-05 — Versioned human credential reset

- Added a current credential record plus append-only, metadata-only credential event history; reset replaces the old hash instead of retaining it.
- Migrated legacy credential hashes into the current credential record and removed legacy hash columns from the identity table.
- Founder-initiated human credential reset creates a new version and revokes every active session atomically. Reactivation remains separate, and the founder credential is protected.
- Added runtime, Tauri and desktop reset controls plus tests for rotation, session revocation, authorization and legacy schema migration.
- Tests and builds remain unexecuted in this environment; Actions jobs have failed before executable steps were created.


## 2026-12-05 — Post-credential-reset continuity refresh

- Recorded PRs #30 and #31, updated the main commit and refreshed the implementation boundary and verification status.
- Remaining identity priorities are MFA, founder credential recovery, device/session administration and fine-grained reviewer/approver grants. Trusted exact-payload procedure publication approval remains a separate gate.


## 2026-12-05 — Trusted exact-payload procedure publication

- Added immutable, expiring publication requests bound to the exact stored procedure content digest, scope, requester and reason.
- Added a separate human publication decision path. The author/requester and reviewer cannot approve; a different authenticated human or founder must decide.
- Approval, publication lifecycle transition and append-only decision events are atomic. Direct lifecycle publication is blocked at the runtime boundary.
- Added full-SOP review details, request/decision UI, Tauri/runtime commands and tests for digest binding, separation of duties, expiry and audit history.
- Runtime tests and desktop/Rust builds remain unexecuted in this environment; CI runner execution remains unavailable.


## 2026-12-07 — Local development infrastructure

- Added an optional Docker Compose PostgreSQL profile for explicit server-database development and integration experiments; it binds to loopback, persists data in a named volume and includes a readiness health check.
- Kept SQLite as the active local application database. PostgreSQL is not connected to the current runtime and Docker is not required for the native desktop application.
- Added Zorin OS setup guidance, safe lifecycle commands, local credential override guidance and criteria for introducing future supporting services.
- Added ADR 0011, root package scripts for the optional PostgreSQL profile, and ignored local `.env` configuration.
- PR #34 was squash-merged to `main` as `639f661233bf25e0ed8af1768b594077530bc3e1`.
- No Docker/Compose runtime, application build or test suite was executed as part of this documentation/infrastructure change.


## 2026-12-07 — Base UI + Animate UI and central assistant home (PR #97)

- Migrated desktop interaction wrappers to Animate UI's Base UI-backed primitives, preserving SIDON-owned component wrappers and styling. Scroll areas and separators use Base UI directly where Animate UI has no corresponding primitive.
- Removed the desktop `radix-ui` dependency and added `@base-ui/react` plus `@animate-ui/react` with the Base UI primitive entry points.
- Made SIDON's conversation workspace the default route, removed the dashboard from primary navigation, and simplified the conversation layout around a compact thread strip and persistent composer.
- A first venture-scoped conversation is provisioned when the selected venture has no conversation history. Existing venture scoping and explicit NVIDIA cloud consent remain in force.
- Verification remains outstanding: no successful CI execution, local frozen install, TypeScript build, Rust check or visual review has been confirmed.
