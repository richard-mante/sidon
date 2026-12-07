# SIDON Current Project State

> Live handoff snapshot. Verify GitHub, open PRs and CI again before relying on time-sensitive status.

**Last updated:** 2026-12-07  
**Default branch:** main  
**Latest verified main commit at this handoff:** 9f777529db058e6ba8fdc61892c5e901c86dd645  
**Latest merged PR:** [#79 — Connect verified NVIDIA document, vision, safety and Kumo models](https://github.com/richard-mante/sidon/pull/79)  
**Current work:** `feat/knowledge-universe-nvidia-retrieval` builds the source vault, local/hosted embeddings, semantic search and first Knowledge Universe workspace.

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
- PR #78 added three verified multimodal chat models, Nemotron 3.5 Embed 1B/8B and Nemotron 3.5 Rerank 8B.
- PR #79 added Nemotron 3.5 Parse, PaliGemma image question-answering, Nemotron 3.5 Content Safety and Kumo Tabular/Relational.
- All eleven specialist entries with verified NVIDIA API references now have task adapters; seven standard chat models are also connected. Fifteen specialist API references remain pending verification and four catalogue entries remain catalogue-only.
- Current branch adds a venture-scoped Knowledge source vault, immutable source text with SHA-256 provenance, chunk offsets, review workflow, SQLite FTS5, local Ollama embeddings, consent-gated NVIDIA embeddings, semantic search and optional consent-gated NVIDIA reranking.
- The first Knowledge Universe workspace supports source capture, source inspection/review with a recorded reason, indexing and full-text/semantic/reranked retrieval. Search only returns approved sources and retains source offsets, title, license and origin.
- The current vector index is a replaceable SQLite JSON-vector store with linear cosine similarity. No dedicated vector database has been selected.
- Graph nodes/edges, entity/claim extraction, PDF/file import, deletion/retention workflow, retrieval-use trace events and the full graph interface are not yet implemented. The current workspace is a truthful source-vault/retrieval layer, not the finished Knowledge Universe.
- Hosted NVIDIA endpoints require explicit consent and remain subject to account quotas and model-specific terms. No silent local-to-cloud fallback is permitted.
- No current model path has real agent tool execution, repository modification, department routing or autonomous operations merely because chat inference works.

## Next implementation sequence

1. Complete the Knowledge source-vault and semantic retrieval branch; verify runtime, desktop and native builds.
2. Connect approved Knowledge retrieval to the agent harness with stable source citations, provenance and task/run trace records.
3. Build native file ingestion and PDF page rendering; connect Nemotron Parse and preserve page-level offsets and source evidence.
4. Add entity/concept/claim extraction with evidence, confidence, scope and founder review before persisting graph edges.
5. Build canonical graph traversal and the interactive Knowledge Universe graph only after those records and queries exist.
6. Connect Kumo Tabular/Relational to explicit, reviewed venture datasets and business analysis workflows.
7. Verify the remaining 15 pending NVIDIA API references before making them callable; leave four catalogue-only entries clearly labelled.
8. Add model streaming/cancellation, usage records, evaluations, task routing and explicit fallback policies.
9. Continue the Operations Universe only when canonical records and event/query contracts support truthful visualizations.

## Verification status

The founder previously reported successful local typecheck, tests, desktop build and Rust check on an earlier baseline. That does not verify the current main commit or this branch. GitHub Actions jobs have recently failed before runner steps were allocated; no successful current CI run or local Zorin verification has been confirmed for this branch. Run workspace typecheck/tests, desktop build, Rust check and native visual smoke tests before treating this milestone as complete. Preserve uncommitted local work during synchronization and verification.
