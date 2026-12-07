# SIDON Current Project State

> Live handoff snapshot. Verify GitHub, open PRs and CI again before relying on time-sensitive status.

**Last updated:** 2026-12-07  
**Default branch:** main  
**Latest verified main commit at this handoff:** 68c1f7c0e8db659c53399bd20bc533d7ac6c7ca4  
**Latest merged PR:** [#87 — Harden NVIDIA specialist response handling](https://github.com/richard-mante/sidon/pull/87)  
**Current work:** `feat/nvidia-pii-detection-adapter` adds the verified Fastino GLiNER2 PII hosted endpoint as a typed, consent-gated specialist capability. PR #87 hardened the shared specialist transport with bounded response streaming and exact embedding dimensions.

## Product direction

SIDON is a private, founder-first, AI-powered operating environment for building and operating a portfolio of software ventures. It is not a conventional dashboard/CRUD application with AI features attached.

The accepted direction, recorded in ADR 0017 and specified in `docs/product/experience-architecture.md`, is:
- Opening SIDON presents an immersive, graph-driven portfolio of ventures.
- Selecting a venture enters its coherent Venture Environment, connecting intelligence/analytics, Operations Universe, Knowledge Universe, departments, projects and conversations.
- The founder communicates naturally with SIDON Central, venture intelligence, departments and agents.
- Conversation is the default interaction. Contextual typed inputs appear when structured information is needed; full forms remain for dense configuration and structured tasks.
- The visual direction is dark-first, premium, futuristic and accessible; usability and truthful data take priority over decorative spectacle.
- SIDON manages AI agents and software systems, not human employees. Founder authority, least privilege, scope isolation, explicit permissions, budgets, approvals, emergency stop and audit remain foundational.
- Linux desktop (Tauri 2) is first; Android companion follows later. Hybrid/local-first/private is the architectural foundation.

## Current implementation

- PR #61 established the founder-first experience and conversational architecture.
- PRs #62–#65 delivered the portfolio entry, venture environment, conversational venture setup and operation history inspector.
- PRs #66–#71 established the Model Hub, provider/model/task contracts, Ollama discovery, secure NVIDIA key storage and a curated 37-entry NVIDIA free-endpoint catalogue with per-model `bestFor` notes.
- PR #72 added persistent, venture-scoped conversations, append-only history, authenticated runtime APIs and native Tauri commands.
- PR #73 connected local Ollama inference to the existing Conversations workspace.
- PR #75 connected NVIDIA hosted chat inference with explicit per-message cloud consent, founder authorization and native keyring-backed credential handling.
- PR #78 added three verified multimodal chat models, Nemotron 3.5 Embed 1B/8B and Nemotron 3.5 Rerank 8B. The current conversation composer supports text turns; image/video input needs attachment support.
- PR #79 adds Nemotron 3.5 Parse (one rendered page image per call), PaliGemma image question-answering, Nemotron 3.5 Content Safety classification, and Kumo Tabular/Relational structured prediction. These are task-specific adapters exposed through authenticated runtime and founder-only native commands with explicit cloud consent.
- PR #81 added Nemotron 3.5 Rerank 1B as a second verified reranker.
- PR #83 distinguishes integrated from merely verified catalogue entries. After the GLiNER2 PII adapter, the registry has 7 integrated chat models, 13 integrated specialist models, 13 specialist API references awaiting verification and 4 catalogue-only entries.
- The 13 specialist adapters cover three multimodal chat models, two embeddings, two rerankers, document parsing, PaliGemma vision, content safety, GLiNER2 PII detection and two Kumo structured-prediction models.
- PR #87 hardened specialist response reads with an 8 MiB streaming cap and exact native embedding dimension checks for Embed 1B/8B.
- The 37-entry catalogue already records each model's strengths and API readiness. Do not present catalogue-only or pending entries as callable.
- Hosted NVIDIA endpoints are for prototyping/research/development under NVIDIA's trial terms and account quotas; verify the terms for each model before production use. No silent local-to-cloud fallback is permitted.
- No current model path has real agent tool execution, repository modification, department routing or autonomous operations merely because chat inference works.

## Next implementation sequence

1. Review the GLiNER2 PII adapter and its cloud-consent boundary, then verify PRs #66–#88 locally on Zorin OS (runtime tests, desktop typecheck/build, Rust check and native visual review), preserving uncommitted changes.
2. Wire embeddings and reranking into the Knowledge Universe retrieval/indexing pipeline with provenance, scope isolation and per-operation cloud consent.
3. Build PDF-to-page rendering, attachment UX and document ingestion/review using Nemotron Parse.
4. Add image attachments to multimodal chat and integrate PaliGemma into visual analysis workflows.
5. Use Content Safety as an advisory signal within an explicit policy pipeline; it must not silently replace policy decisions or auto-block work. GLiNER2 PII is detector-only and sends text to NVIDIA; it must never be called as an automatic preflight without explicit consent.
6. Connect Kumo Tabular/Relational to actual structured business datasets with explicit schema mapping, data validation and user review.
7. Verify the remaining 13 pending catalogue API references before implementing or marking them callable; leave the 4 catalogue-only entries clearly labelled.
8. Add streaming/cancellation, inference usage records, evaluation harnesses, task routing and explicit fallback policies.
9. Continue the Knowledge Universe and Operations Universe UI only when canonical records and event/query contracts support truthful visualizations.

## Verification status

The founder previously reported successful local typecheck, tests, desktop build and Rust check on an earlier baseline. That does not verify the current main commit or this branch. GitHub Actions jobs have recently failed before any runner steps were allocated; no successful current CI run or local Zorin verification has been confirmed for this branch. Run workspace typecheck/tests, desktop build, Rust check and native visual smoke tests before treating this milestone as complete. Preserve uncommitted local work during synchronization and verification.
