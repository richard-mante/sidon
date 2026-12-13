# ADR 0022 — Workspace-scoped Knowledge Universe graph

- **Status:** Accepted implementation direction
- **Date:** 2026-12-13
- **Decision owners:** Founder
- **Context:** Personal workspaces now support private knowledge ingestion, lexical retrieval and a local Markdown vault. The canonical graph implementation remains venture-only: entities, claims, evidence and reviews require an organization/venture scope. This leaves personal knowledge unable to become a connected, inspectable body of knowledge and makes the Knowledge Universe inconsistent across workspace types.
- **Options considered:**
  - Keep personal knowledge as disconnected documents and restrict graph authoring to ventures.
  - Create a second, personal-only graph schema and duplicate graph behavior.
  - Generalize graph persistence and contracts around canonical workspace identity while preserving organization/venture context as optional legacy context.
- **Decision:** Adopt the third option. A workspace is the primary isolation boundary for Knowledge Universe records. Every entity, claim, evidence record and review belongs to exactly one workspace. Organization and venture identifiers remain optional context for organization workspaces and must be both present or both absent. Existing venture records migrate into their canonical organization workspace (the organization workspace ID is the organization ID). Personal workspace records have no organization or venture context and are authorized through the existing personal-workspace owner and canonical membership checks.
- **Rationale:** Personal and organization knowledge should use the same provenance, evidence, review and graph semantics without duplicating the domain model. Workspace identity already exists as the stable ownership boundary for personal and organization contexts. Preserving optional organization/venture context keeps existing venture behavior and filters intact.
- **Implementation constraints:**
  - Add an additive numbered SQLite migration; never rewrite applied migrations.
  - Preserve existing entity/claim/evidence/review IDs, timestamps, append-only history, uniqueness and foreign-key guarantees when migrating existing rows.
  - Enforce workspace equality at the data layer for entities, claims, evidence, reviews, documents and chunks. Never rely only on desktop filters.
  - Keep existing venture-scoped contracts and routes backward-compatible while adding workspace-scoped contracts and owner-authorized personal routes.
  - Personal graph commands must resolve the active personal workspace and verify both `personal_workspace_owners` ownership and active canonical owner membership using the existing authorization boundary.
  - Evidence must cite exact chunk offsets and excerpts from documents in the same workspace. A claim without evidence cannot be reviewed; only the latest accepted review may produce a graph edge.
  - Keep proposed and rejected claims inspectable in claim history but out of the accepted graph.
  - Idempotency keys, entity uniqueness and graph queries must be workspace-isolated. An identifier from another workspace must never resolve through a personal query.
  - The local vault remains a portable representation of source documents; it does not become a separate graph authority.
  - Do not introduce a graph database or vector service for this slice.
- **Delivery sequence:**
  1. Add workspace-aware contracts and migration with preserved legacy records.
  2. Add shared workspace graph store operations and personal owner-authorized runtime routes.
  3. Add isolation, migration, idempotency, evidence-offset and review lifecycle tests.
  4. Connect the personal Knowledge page to entity/claim authoring and a real accepted-relationship graph, with source inspection.
  5. Add scoped graph retrieval to the personal assistant only after the runtime graph query is available and evidence references can be preserved.
- **Acceptance:** A founder can create entities and evidence-backed claims in a personal workspace, review claims, and explore accepted relationships. All records and evidence are isolated to that workspace; legacy venture graph data and behavior remain intact; every displayed edge opens its source evidence; no fabricated graph data is shown.
- **Revisit triggers:** Workspace hierarchy changes, measured query scale, or evidence that a separate graph backend is required.
