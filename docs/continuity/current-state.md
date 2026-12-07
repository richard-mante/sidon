# SIDON Current Project State

> Live handoff snapshot. Verify GitHub, open PRs and CI again before relying on time-sensitive status.

**Last updated:** 2026-12-07  
**Default branch:** main  
**Latest verified main commit at this handoff:** b99c2d6fe2b39fe371cffc012b5bfb51f7b74880  
**Latest merged PR:** [#78 — Add NVIDIA multimodal chat and Knowledge retrieval adapters](https://github.com/richard-mante/sidon/pull/78)  
**Repository history note:** the provider-neutral `model-gateway.ts` and NVIDIA adapter source were initially created through direct main commits rather than their feature PRs. PRs #73, #75 and #78 complete the tested runtime, UI, credential, multimodal chat and retrieval integration around those files.  
**Additional main commit:** the provider-neutral `model-gateway.ts` entry-point file was committed directly to main while updating its test seam; the complete Ollama adapter, runtime integration, UI and tests are in PR #73.  
**Current work:** adding Nemotron 3.5 Content Safety as a consent-gated specialist operation on feat/nvidia-content-safety. Next: PaliGemma vision and Kumo structured prediction, then remaining specialist APIs.  
**Verification:** PR #78 adds multimodal chat and retrieval adapter tests. No local runtime tests, desktop typecheck/build, Rust check or native visual verification have been run in this environment; complete the full verification on the founder's Zorin machine before treating these changes as production-ready.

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
- The provider-neutral Model Hub is a first-class foundation: local Ollama, NVIDIA NIM/API Catalog, OpenAI-compatible endpoints and native cloud providers, with explicit model capabilities, cost/privacy boundaries and founder-controlled routing (ADR 0018).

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
- Production model gateway and standardized agent harness.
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

PR #61 formalized the founder's clarified experience in ADR 0017 and docs/product/experience-architecture.md, aligned vision, strategy, architecture, portfolio, agent workforce, Knowledge/Operations integration, README and AI continuity, and replaced the conflicting roadmap sequence with an experience-led delivery plan.
PR #62 made Portfolio the application entry route, added a data-backed venture selection grid and founder-only venture creation, and reorganized navigation.
PR #63 connected the first Venture Environment to real runtime records and added scoped request intake.
PR #64 made new-venture setup conversational and contextual, removing the need to manually enter a generated slug.
PR #65 added an operation history inspector backed by the authenticated runtime history API. It displays persisted events and attribution; it does not claim agent execution.
PR #66 establishes the provider-neutral Model Hub architecture and sequencing in ADR 0018, including a 37-entry NVIDIA Free Endpoint catalogue with individual workload notes. PR #67 adds provider/model/profile/task-routing contracts and privacy-aware route selection. PR #68 adds an authenticated loopback-only Ollama status/model inventory path and a searchable NVIDIA catalogue screen. PR #69 adds Linux Secret Service key storage and a one-token NVIDIA NIM connection probe. PR #70 centralizes the 37-entry catalogue in @sidon/contracts and tracks exact API readiness: 7 chat-completions IDs verified, 11 multimodal/retrieval/specialist IDs verified, 15 specialist operations pending endpoint verification, and 4 catalogue-only entries. NVIDIA API keys can be stored in Linux Secret Service and tested with a one-token probe. Actual NVIDIA conversation inference, all specialist endpoint adapters, Ollama generation/pull and durable provider connections remain unimplemented.
PR #63 added a venture overview built from actual operations, agent profiles and task records, plus a scoped request-intake composer that registers durable operations. PR #64 replaced the multi-field venture creation form with guided conversational intake and automatic identifier generation. Neither claims model responses or agent execution.
PR #63 Actions jobs failed before execution steps were allocated; no source test failure was demonstrated. PR #64 did not surface workflow runs in the connector. PR #66 was documentation-only. PR #67 adds contract/domain source and authored tests; PR #68 adds Ollama runtime discovery and the desktop Model Hub; PR #69 adds Linux keyring-backed NVIDIA credential handling and a connection probe. PR #70 centralizes model registry metadata and adds catalogue tests. Local execution and native visual verification are still required.

Before further implementation:
1. Complete local typecheck, runtime tests, desktop build, Rust check and native visual verification for PRs #68–#75 on Zorin OS, preserving uncommitted changes.
2. Verify local Ollama and hosted NVIDIA chat on the founder machine, including key isolation, cloud-consent behavior and current model availability/quotas.
3. Add native streaming transport and Ollama model pull/progress.
4. Implement task-specific adapters for the 11 verified NVIDIA specialist APIs and verify the remaining 15 specialist endpoints plus 4 catalogue-only entries before claiming the full catalogue is integrated.
5. Add other hosted providers only after provider connection records, explicit data policies, usage tracking and per-provider credential handling are in place.
4. Implement Ollama model pull/progress and streaming; then add specialist NVIDIA adapters for the 11 verified non-chat endpoints and verify the remaining 15 specialist endpoints plus 4 catalogue-only entries.
5. Add OpenAI-compatible and native OpenAI/Anthropic/Gemini adapters after the first provider gateway is stable. Build Knowledge and Operations graph experiences only after canonical records and event/query contracts support truthful visualizations.
