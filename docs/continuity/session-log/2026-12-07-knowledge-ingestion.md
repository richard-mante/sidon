# 2026-12-07 — Knowledge Universe ingestion foundation

## Objective

Begin the first real Knowledge Universe vertical slice from the accepted ADR 0012 and the Knowledge Universe specification. Avoid graph UI or synthetic data until canonical, scoped records exist.

## Repository findings

- Runtime SQLite currently used migrations 1 and 2; there were no knowledge-specific contracts, tables, stores or runtime operations.
- Runtime had NVIDIA embedding and reranking adapters, but no canonical knowledge source/document/chunk persistence or retrieval integration.
- The accepted specification requires source licensing, provenance, organization/venture/project scope, immutable evidence trails, untrusted-content handling and a staged path from canonical records to search and semantic retrieval.
- Existing runtime requests are framed over a 64 KiB local Unix-socket protocol, so the first document ingestion contract is intentionally bounded to 8,000 characters.

## Implemented on this branch

Branch: feat/knowledge-source-ingestion-foundation  
Pull request: [#94](https://github.com/richard-mante/sidon/pull/94) (open, not merged)

- Add knowledge contracts for source type/origin, license and usage constraints, Markdown/plain-text documents, SHA-256 digests, source scope, document records and addressable chunks.
- Add SQLite migration 3 for knowledge_sources, knowledge_documents and knowledge_chunks, with venture-scope foreign keys/triggers, immutable record guards and lookup indexes.
- Add atomic, idempotent local document ingestion with 1,800-character chunks and 200-character overlap. Chunk offsets are JavaScript UTF-16 code-unit offsets into the original document.
- Add source listing and document detail retrieval.
- Add authenticated runtime operations that enforce scope in the runtime and hide unauthorized document details as not found.
- Add native Tauri commands for creating documents, listing sources and retrieving document detail.
- Add store and runtime tests for chunk offsets, digests, idempotency, conflicts, immutable records, size limits, scope isolation and authentication.
- Update the Knowledge Universe specification and changelog to distinguish this first slice from the complete planned capability.

## Boundaries

- No file-backed Markdown vault or export/import yet; text content is stored in private SQLite.
- One source record currently owns one document record; multi-document sources and explicit document versioning are future work.
- No entity/concept extraction, claims, evidence records, relationships, review queues, full-text search, embeddings, vector index, retrieval or graph UI.
- No NVIDIA/Ollama calls occur during ingestion. This path is local persistence only.
- This branch has not been typechecked or executed. No tests, desktop build, Rust check or native visual review are claimed as passed.

## Next verification and continuation

1. Review the complete diff and ensure migration, SQL foreign keys, scope checks, IPC size bounds and Rust command registration are correct.
2. Run frozen install, runtime tests/typecheck, desktop typecheck/build and cargo check on Zorin; diagnose the GitHub Actions jobs that currently expose no steps/logs.
3. If verified, merge this storage/API slice.
4. Follow with provenance-backed entity/concept/claim/evidence/relationship contracts and scope-safe exact/full-text search before embedding or graph UI.


## Additional integration review

- Reviewed open PR #92 for NVIDIA Background Noise Removal over NVCF gRPC.
- The WAV/protobuf transport, response bounds, managed artifact path checks and native founder/consent boundary are distinct from the Knowledge ingestion work.
- Found that the initial RuntimeRequestContext refactor released the RuntimeManager mutex for every request. Patched PR #92 so ordinary requests remain serialized through request_with_token(), while only the long-running BNR operation explicitly uses a lock-free request context.
- PR #92 remains open and merge-conflicted with main. Its branch must be rebased after PR #94 is resolved and requires local Zorin tests, cargo check and a live NVIDIA integration test before merge.
- PR #92 has not changed main's NVIDIA specialist integration count.
