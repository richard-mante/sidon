# SIDON Current Project State

> Live handoff snapshot. Verify GitHub, open PRs and CI again before relying on time-sensitive status.

**Last updated:** 2026-12-07  
**Default branch:** main  
**Latest verified main commit at this handoff:** 85165acce8ef0c6fa7eca35b17109c3e378c310e  
**Latest merged PR:** [#73 — Connect SIDON conversations to local Ollama inference](https://github.com/richard-mante/sidon/pull/73)  

**Current work:** secure NVIDIA NIM conversation inference for the seven verified chat models is being implemented on feat/nvidia-nim-conversation-inference.  
**Verification:** PR #73's authored tests cover Ollama generation and trusted conversation replies, but GitHub Actions did not allocate runners and no local runtime tests, desktop typecheck/build, Rust check or native visual verification have been run in this environment. The NVIDIA branch adds runtime, Rust allowlist and UI coverage; verify it on the founder machine before relying on it.

## Product direction

SIDON is a private, founder-first, AI-powered operating environment for building and operating a portfolio of software ventures. It is not a conventional dashboard/CRUD application with AI features attached.

The accepted direction, recorded in ADR 0017 and specified in docs/product/experience-architecture.md, is:
- Opening SIDON presents an immersive, graph-driven portfolio of ventures.
- Selecting a venture enters its coherent Venture Environment, connecting intelligence/analytics, Operations Universe, Knowledge Universe, departments, projects and conversations.
- The founder communicates naturally with SIDON Central, venture intelligence, departments and agents.
- Conversation is the default interaction. Contextual typed inputs appear when structured information is needed; full forms remain for dense configuration and structured tasks.
- The visual direction is dark-first, premium, futuristic and accessible, with purposeful motion and truthful visualization.
- Conventional lists, tables and settings are supporting tools, not the product's defining experience.
- Knowledge Universe and Operations Universe are distinct, connected graphs backed by canonical evidence and operational records. No simulated activity or fabricated relationships.
- Conversation does not grant authority or bypass scope, policy, budgets, approvals, emergency stop or audit.
- The product is private and founder-first now. SaaS remains conditional on real-world proof.
- The provider-neutral Model Hub is a first-class foundation: local Ollama, NVIDIA NIM/API Catalog, OpenAI-compatible endpoints and native cloud providers, with explicit model capabilities, cost/privacy boundaries and founder-controlled routing (ADR 0018). Ollama chat is merged; the NVIDIA chat adapter is now in progress. The seven catalogue entries marked `chat_api_verified` are the only NVIDIA entries selectable for chat; specialist endpoints remain distinct workloads.

The authoritative delivery sequence is planning/implementation/PROJECT-BLUEPRINT.md. ROADMAP.md points to that sequence. PR #61 also reconciled ADR 0015/0016, refreshed the continuity handoff and session log, and recorded the documentation-only verification boundary. The founder experience must be built progressively alongside the trusted runtime, not postponed until all backend systems are complete and not represented by a disconnected mock dashboard.

## Verified repository baseline on main

The feature branch is based on PR #62 merge commit e37ef78. During this work, an unconnected VentureOverviewPage component was accidentally committed directly to main as d16f6eabe4b1c89576e55a643ff7eee030618813 while creating the file without an explicit branch. It does not change the running application by itself. The feature branch carries the matching component and wires it into the authenticated venture route. All subsequent changes are being made through reviewable PRs.

Merged work includes:
- Desktop UI foundation, navigation and design-system work through PRs #43–#54.
- Runtime/database migrations and persistence improvements.
- Scoped runtime agent registry reads (PR #56).
- Governed agent profile creation (PR #57).
- Desktop Agents registry page (PR #58).
- Animation primitive/provider cleanup (PR #59).
- Curated Agent Library with 18 specialist templates and persisted template provenance (PR #60).
- Immersive Portfolio entry route, accessible venture cards, founder-only venture creation and Portfolio/Venture/Governance navigation (PR #62).
- Venture Environment overview with truthful operation, agent-profile and task data plus durable request intake (PR #63).
- Conversational venture setup with contextual name input and automatically generated identifier (PR #64).

The current desktop is Tauri 2 with React 19, Vite and TypeScript. The runtime is a separately supervised Node/TypeScript process with authenticated local Unix-socket IPC and a per-launch private capability channel. SQLite is the local persistence baseline; Docker Compose remains optional supporting infrastructure.

The Agent Library is currently a curated set of static templates, not yet a full executable package registry. Creating an agent profile does not grant tools, permissions or execution capability.

## Important implementation boundary

The repository has useful foundations for identity/session, organization and venture scope, operations, procedures, agent/skill lifecycle, policy, budgets and emergency controls. However, the product is not yet a functioning autonomous agent operating system.

Not yet demonstrated as a complete end-to-end system:
- Complete production model gateway and standardized agent harness; Ollama chat is implemented and NVIDIA hosted chat is being added, but streaming, usage accounting, specialist task adapters and other cloud providers remain incomplete.
- Fail-closed secure tool broker and sandboxed side-effect execution.
- Durable workflow orchestration with full checkpoint/retry/recovery semantics.
- Live, event-derived Operations Universe.
- Canonical Knowledge Universe ingestion, retrieval and graph.
- Department conversations routed into durable operations.
- Evidence-backed end-to-end software delivery by SIDON.
- Complete founder-machine acceptance and production packaging.

Knowledge Universe, Operations Universe and Evolution Engine remain accepted product directions/specifications, not claims of implemented capability.

## Verification status

The founder previously reported successful local typecheck, tests, desktop build and Rust check on the earlier baseline. A prior test count of 139 passed before PRs #48–#58; do not treat that as verification of the latest main commit. PR #60's GitHub Actions attempt failed before runner steps were allocated, which is not evidence of a source/test failure. The latest codebase still needs one comprehensive founder-machine verification pass after the current development phase is complete.

PR #59's animation simplification requires visual verification in the native app. Do not claim the earlier animation glitch is resolved until that has been checked.

## Current implementation work

- PR #61 established the founder-first, immersive and conversation-led product architecture in ADR 0017.
- PRs #62–#65 delivered the Portfolio entry, first Venture Environment, conversational venture setup and persisted operation history inspector.
- PRs #66–#70 established the Model Hub, provider/model/task contracts, Ollama discovery, NVIDIA key storage and a 37-entry curated NVIDIA catalogue. The catalogue records each model's workload strengths and exact integration readiness; it distinguishes seven verified chat-completion IDs from specialist APIs.
- PR #71 refreshed the Model Hub implementation handoff.
- PR #72 added persistent, venture-scoped conversations, append-only message history, authenticated Tauri commands and scope checks.
- PR #73 connected the existing Conversations workspace to non-streaming local Ollama inference. It verifies that the selected model is installed, keeps requests on loopback, stores trusted assistant replies and has no cloud fallback.
- Current branch `feat/nvidia-nim-conversation-inference` adds NVIDIA hosted chat inference for the seven curated `chat_api_verified` entries. The native host retrieves the API key from Linux Secret Service, fetches authorized conversation context, calls NVIDIA directly and asks the runtime to persist the reply. The raw key is not sent to the runtime or renderer. The conversation selector combines installed Ollama models with NVIDIA chat models when a key is configured.
- NVIDIA specialist models are not all ordinary chat models. Embeddings, reranking, document parsing, PII/safety, speech and multimodal APIs need their own task-specific adapters. The registry tracks these individually; do not claim all 37 entries can be invoked through chat.

## Next implementation sequence

1. Finish and verify NVIDIA hosted chat inference for the seven chat models, including runtime authorization, keyring handling, rate-limit diagnostics and model-specific labels.
2. Implement the verified NVIDIA specialist endpoints as separate adapters for embeddings, reranking, document parsing, PII/safety and multimodal tasks; verify remaining pending catalogue entries before marking them callable.
3. Add Ollama model pull/progress and streaming, then design streaming/cancellation transport shared by hosted providers.
4. Add OpenAI-compatible and native OpenAI/Anthropic/Gemini adapters with explicit provider/data-policy selection and no silent local-to-cloud fallback.
5. Add inference usage records, evaluation harnesses and policy-based task routing.
6. Continue toward real Knowledge Universe and Operations Universe experiences only when canonical records and event/query contracts support truthful visualizations.

## Verification status

The founder previously reported successful local typecheck, tests, desktop build and Rust check on an earlier baseline. That does not verify the latest main commit or this branch. GitHub Actions runner allocation has been unreliable; no successful current CI run or local Zorin verification has been confirmed for this branch. Run the full workspace typecheck/tests, desktop build, Rust check and native visual smoke test before treating this milestone as complete. Preserve uncommitted local work during synchronization and verification.
