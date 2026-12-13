# Personal Knowledge Universe graph — implementation plan

**Decision:** [ADR 0022](../decisions/0022-workspace-scoped-knowledge-graph.md)

## Current verified foundation

- Personal workspaces have a stable workspace ID and owner registry.
- Personal knowledge supports private source/document ingestion, immutable chunks, full-text search and owner-authorized document retrieval.
- The desktop app writes personal documents to an app-managed local Markdown-compatible vault with restrictive Unix permissions and conflict-safe synchronization.
- Migration 20 makes the canonical graph tables workspace-scoped while retaining optional organization/venture context for existing venture records. Personal entity/claim create, list, review and graph query operations are implemented in the runtime with owner-only authorization and same-workspace evidence validation.

## Remaining delivery

1. **Desktop experience**
   - Extend the personal Knowledge page with entities, proposed claims, review history and accepted graph relationships.
   - Every graph edge must open the exact source document/chunk and excerpt offsets.
   - Keep proposed/rejected claims visible in the review surface, not as accepted graph edges.
   - Provide a useful accessible list/detail alternative to the spatial graph.

2. **Verification**
   - Add tests for legacy migration preservation, personal workspace isolation, duplicate entity behavior, idempotent claim replay/conflict, exact evidence excerpts, cross-workspace entity/evidence rejection, evidence-required review, append-only history and accepted/rejected graph visibility.
   - Add UI coverage for empty, loading, error and populated states.
   - Tests, typechecks and builds remain intentionally unrun until the founder requests local verification.

## Explicit non-goals

- No fabricated or inferred edges without persisted claims and evidence.
- No automatic acceptance of model-extracted claims.
- No cross-workspace entity resolution or shared knowledge.
- No graph database, vector database or remote embedding dependency.
- No change to the local vault's authority or file permissions.
