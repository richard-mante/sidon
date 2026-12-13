# Personal Knowledge Universe graph — implementation plan

**Decision:** [ADR 0022](../decisions/0022-workspace-scoped-knowledge-graph.md)

## Current verified foundation

- Personal workspaces have a stable workspace ID and owner registry.
- Personal knowledge supports private source/document ingestion, immutable chunks, full-text search and owner-authorized document retrieval.
- The desktop app writes personal documents to an app-managed local Markdown-compatible vault with restrictive Unix permissions and conflict-safe synchronization.
- The canonical graph tables and APIs are currently venture-scoped. They require organization and venture IDs and validate evidence against venture documents.

## Required vertical slice

1. **Canonical workspace scope**
   - Add `workspace_id` to entities, claims, evidence and claim reviews.
   - Existing organization/venture records map to the organization workspace ID.
   - Keep organization and venture context nullable as a pair for personal records.
   - Preserve IDs, review history, append-only behavior, unique constraints and foreign-key integrity.

2. **Workspace graph contracts and store**
   - Add workspace entity create/list, claim create/list/review and graph query schemas.
   - Reuse the existing entity normalization, idempotency digest, exact evidence-offset validation and latest-review semantics.
   - Resolve every entity and evidence document/chunk within the supplied workspace.
   - Keep current venture API contracts stable during the transition.

3. **Authorization and routes**
   - Add personal workspace routes under `workspace.knowledge`.
   - Require active personal workspace ownership and active canonical owner membership for every read and write.
   - Do not accept organization or venture IDs from the client as a substitute for the resolved workspace.
   - Return generic not-found behavior for records outside the authorized workspace.

4. **Desktop experience**
   - Extend the personal Knowledge page with entities, proposed claims, review history and accepted graph relationships.
   - Every graph edge must open the exact source document/chunk and excerpt offsets.
   - Keep proposed/rejected claims visible in the review surface, not as accepted graph edges.
   - Provide a useful accessible list/detail alternative to the spatial graph.

5. **Verification**
   - Add tests for legacy migration preservation, personal workspace isolation, duplicate entity behavior, idempotent claim replay/conflict, exact evidence excerpts, cross-workspace entity/evidence rejection, evidence-required review, append-only history and accepted/rejected graph visibility.
   - Add UI coverage for empty, loading, error and populated states.
   - Tests, typechecks and builds remain intentionally unrun until the founder requests local verification.

## Explicit non-goals

- No fabricated or inferred edges without persisted claims and evidence.
- No automatic acceptance of model-extracted claims.
- No cross-workspace entity resolution or shared knowledge.
- No graph database, vector database or remote embedding dependency.
- No change to the local vault's authority or file permissions.
