# Personal Knowledge Universe graph — implementation status

**Decision:** [ADR 0022](../decisions/0022-workspace-scoped-knowledge-graph.md)

## Implemented foundation

- Personal workspaces have a stable workspace ID and owner registry.
- Personal knowledge supports private source/document ingestion, immutable chunks, full-text search and owner-authorized document retrieval.
- The desktop app writes personal documents to an app-managed local Markdown-compatible vault with restrictive Unix permissions and conflict-safe synchronization.
- Migration 20 makes the canonical graph tables workspace-scoped while retaining optional organization/venture context for existing venture records. Existing venture IDs, evidence and review history are preserved.
- Personal entity/claim create, list, review and graph query operations are available through owner-authorized runtime routes. Evidence must match exact source-relative offsets within a same-workspace chunk; only the latest accepted review exposes a graph edge.
- The Personal Knowledge page reuses the graph experience for personal workspaces: entity authoring, evidence-backed claim creation, proposed-claim review, accepted relationship exploration and evidence inspection.
- Evidence cards open the exact cited source chunk and highlight the excerpt using its persisted source-relative offsets.
- Personal conversation replies retrieve up to six lexical passages and up to eight relevant claims whose latest human review is accepted. The context is workspace-scoped, bounded, treats source text as untrusted data, redacts credential-like values and asks SIDON to cite [K#] and [G#] references.

## Remaining verification and follow-up

- Runtime migration and personal graph lifecycle tests have been added, but tests, typechecks and builds remain intentionally unrun until the founder requests local verification.
- Add desktop UI coverage for empty, loading, error, populated, review and source-inspection states.
- Multi-document source versioning, richer import/export and semantic retrieval remain later Knowledge Universe capabilities. No vector service is required for the current implementation.

## Explicit non-goals

- No fabricated or inferred edges without persisted claims and evidence.
- No automatic acceptance of model-extracted claims.
- No cross-workspace entity resolution or shared knowledge.
- No graph database, vector database or remote embedding dependency in this slice.
- No change to the local vault's authority or file permissions.
