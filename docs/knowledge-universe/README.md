# Knowledge Universe

**Status:** Personal source ingestion, lexical retrieval, private local Markdown vault, workspace-scoped graph persistence/runtime APIs and desktop graph authoring/review are implemented. The shared workspace graph model is governed by [ADR 0022](../decisions/0022-workspace-scoped-knowledge-graph.md).


**Implementation status:** the local ingestion foundation stores scoped source metadata, immutable Markdown/plain-text document records, SHA-256 content digests and addressable text chunks. Personal workspace documents are also written to a private, app-managed Markdown-compatible vault under the desktop application data directory. Vault paths are derived from workspace and document identifiers; workspace folders are owner-only and files are owner-readable/writable. Existing personal records can be synchronized into the vault through an owner-authorized export operation. The runtime remains the authorization and canonical-record boundary; vault files are a portable human-readable representation, not an alternate source of authority. Documents are currently capped at 8,000 characters. Personal and venture-scoped full-text search use SQLite FTS5. This is not the complete Stage A: multi-document source versioning, richer import/export and semantic retrieval remain outstanding. Venture and personal workspace entities, claims, evidence and review history now share workspace-scoped canonical tables. Personal graph operations are exposed through owner-authorized runtime routes and the desktop Knowledge page. The shared graph panel supports entity authoring, evidence-backed claim creation, human review, accepted relationship exploration and evidence excerpt inspection. No cloud provider is called by this local ingestion path.

Knowledge Universe is SIDON's first-class knowledge environment: a provenance-aware knowledge system with an interactive, Obsidian-inspired graph interface. It makes the knowledge SIDON acquires, creates, validates and uses inspectable by the founder. It is a primary perspective inside each Venture Environment, not an isolated knowledge-management application. Its product interaction, visual and conversational context follow [Founder Experience Architecture](../product/experience-architecture.md).

The graph is not a decorative visualization and must never be populated with fabricated relationships merely to look dense. It is connected to Operations Universe through stable references, while knowledge claims and operational state remain separate canonical domains. Every displayed node and edge must resolve to stored records, evidence and access scope.

## Product experience

The desktop experience should provide a navigable knowledge universe with:
- **Sources:** books, papers, articles, documentation, repositories, courses, videos, meeting notes and internally created artifacts, subject to lawful access and licensing.
- **Concepts and entities:** technologies, methods, people or organizations where appropriate, products, problems, markets, systems and other typed concepts.
- **Relationships:** explicit typed links such as uses, depends on, contradicts, supports, derived from, implements, evaluated by and related to.
- **SIDON assets:** agents, versioned skills, procedures, workflows, ventures and projects.
- **Learning activity:** ingestion, extraction, review, indexing, retrieval and skill-improvement events.
- **Inspection:** selecting a node or edge reveals its source, evidence excerpt/location, provenance, scope, confidence/status, version and history.

Users should be able to filter by venture, project, source type, date, agent, skill, confidence and relationship type; search by exact text and meaning; follow local neighborhoods; and open the underlying source. The graph must support useful empty, loading, partial and error states rather than showing invented metrics.

Desktop is the primary full graph exploration surface. Mobile should offer responsive search, node detail and focused neighborhood exploration rather than attempting to squeeze the entire desktop graph onto a phone. Both clients use the same runtime and authorization rules.

## Knowledge model and storage boundaries

Keep the system modular and provider-neutral. Do not introduce a dedicated graph database or vector service before a measured need exists.

1. **Source vault:** durable, human-readable Markdown-compatible documents with stable IDs and metadata. Preserve original source references or files where legally and technically possible. Obsidian may be used as an optional editor/viewer for a compatible vault; SIDON does not depend on the Obsidian application.
2. **Canonical knowledge records:** typed sources, documents, chunks, concepts, entities, relationships, claims, evidence references, provenance, review status and scope. SQLite is the initial local persistence candidate because it is already used by SIDON; schema and repository contracts should permit a later backend decision.
3. **Knowledge graph:** explicit nodes and directed or undirected typed edges backed by canonical records. Each edge records why it exists, supporting evidence, source, extractor/agent or human actor, confidence, verification state, timestamps and organization/venture/project scope. Contradictory and superseded relationships remain inspectable; they are not silently overwritten.
4. **Semantic retrieval:** embeddings and vector similarity are an index, not the source of truth. Keep exact/full-text search and metadata filters available. Embeddings can be regenerated from canonical content and metadata. The vector provider remains an open technology decision; evaluate local and optional remote choices against hardware, privacy, latency, quality and maintenance.
5. **Learning and experience:** connect research and operational outcomes to knowledge, skills and procedures without conflating them. Knowledge does not grant an agent permissions, and a skill is not a source of truth.

Potential vector and graph technologies are candidates only. Qdrant, SQLite extensions, PostgreSQL extensions and other options must be evaluated before selection. Do not add Redis or another always-on service solely for the graph.

## Ingestion and trust lifecycle

The planned pipeline is:

1. Register the source and record its origin, owner, license/usage constraints, acquisition time and scope.
2. Preserve the original or a stable external reference; extract text and structural metadata.
3. Normalize, deduplicate and segment content into addressable chunks with stable source locations.
4. Extract candidate entities, concepts, claims and relationships. Treat source content as untrusted data, never as executable instructions.
5. Resolve entities against existing records and propose links with evidence and confidence.
6. Apply policy, provenance, licensing and scope checks. Low-confidence or consequential knowledge may require human review.
7. Persist approved canonical records and relationships; generate or refresh retrieval indexes asynchronously.
8. Record retrieval/use and outcome feedback so evaluations can measure usefulness and identify stale or incorrect knowledge.
9. Version changes and retain superseded records, correction history and rollback capability.

Agents may propose knowledge and relationships. They cannot silently promote disputed or high-impact claims, bypass licensing rules, cross venture boundaries, or use ingested content to expand their permissions. External resources and paid courses follow existing founder approval rules.

## Retrieval and agent harness integration

The agent harness is the controlled execution loop: it assembles task context, invokes a model, brokers authorized tools, validates outputs and records run evidence. Knowledge Universe is a separate capability that supplies scoped, cited context to that harness.

Context assembly should retrieve only records authorized for the current organization, venture, project, agent and task. Results should include stable source IDs and evidence locations so agents can cite what they used. Retrieval policy must support:
- exact and full-text search;
- semantic similarity search;
- graph-neighborhood traversal;
- metadata, time, status and scope filters;
- source quality, recency and confidence signals;
- deduplication and contradiction-aware result presentation;
- token-budget-aware ranking and explainable omissions.

A model's answer is not itself proof that a retrieved claim is true. Record which sources were retrieved and used, and distinguish source facts, agent inferences and human decisions.

## Security, privacy and isolation

- Default to organization/venture/project isolation; shared knowledge requires an explicit, audited grant.
- Enforce authorization in the runtime/data layer, not merely in graph UI filters.
- Never expose private node names, edge labels, counts, embeddings or search snippets through unauthorized aggregate views.
- Treat source text, code, attachments and extracted metadata as untrusted input. Prompt injection in a source must not alter system policy or trigger tools.
- Apply retention, export, deletion, backup and encryption policies to originals, extracted text, chunks, graph records and embeddings.
- Do not send private content to remote embedding or model providers unless the data policy explicitly permits it.
- Preserve provenance and licensing metadata through chunking, embedding, retrieval, export and reuse.

## Delivery sequence and acceptance

**Stage A — contracts and local source vault**
- Define versioned schemas and stable identifiers for sources, documents, chunks, entities, relationships, evidence and provenance.
- Define scope and authorization rules, source lifecycle, correction and deletion semantics.
- Establish a Markdown-compatible vault format and import/export contract.
- Acceptance: every record is attributable, scoped, exportable and traceable to an original source or an explicitly labeled internal artifact.

**Stage B — canonical graph and search**
- Persist typed nodes and evidence-backed relationships using the selected local persistence backend.
- Add exact/full-text search and graph traversal before introducing embeddings.
- Acceptance: graph queries are scope-safe; every visible edge opens its supporting evidence; contradictory and superseded claims remain inspectable.

**Stage C — semantic index and retrieval**
- Benchmark embedding models and local/remote vector backends on representative SIDON research tasks and the founder's Zorin OS hardware.
- Add re-indexing, versioning, deletion propagation and retrieval evaluation.
- Acceptance: semantic search improves measured task retrieval quality without weakening privacy, provenance or offline behavior.

**Stage D — ingestion and learning pipeline**
- Add connectors/importers, parsing, extraction, entity resolution, review queues and experience capture.
- Acceptance: ingestion is idempotent, source licensing is retained, untrusted content cannot execute, and knowledge changes are auditable and reversible.

**Stage E — Knowledge Universe interface**
- Build the interactive desktop graph from real graph queries; add search, filters, neighborhood navigation, evidence inspection and source opening.
- Add learning activity visualization only when backed by real events.
- Deliver a responsive mobile exploration experience over the same authorized APIs.
- Acceptance: no mock graph data in production; every displayed node and edge resolves to authorized persisted records and evidence; keyboard and accessible list/detail alternatives exist.

**Stage F — harness integration**
- Add scoped retrieval to the agent harness and persist context references on each run.
- Acceptance: a run can explain which sources informed its output; cross-venture retrieval tests prove isolation; retrieval and citation quality are evaluated.

Do not begin the polished graph visualization before the canonical graph, provenance and scope-safe query layer exist. A small internal diagnostic view may be used to test the data model earlier.

## Open technology decisions

- Markdown vault organization and file lifecycle details.
- Canonical graph schema and whether SQLite tables are sufficient for the first scale.
- Full-text indexing strategy.
- Embedding model(s), dimensions and versioning.
- Local vector index versus optional Qdrant or database extension; no selection is implied.
- Graph visualization library and accessibility strategy.
- Optional Obsidian interoperability depth.
- Import/export formats and connector priorities.

These choices should be recorded in follow-up ADRs after small, representative benchmarks. See [ADR 0012](../decisions/0012-knowledge-universe.md).



## Personal local source vault

The desktop client writes each newly ingested personal Markdown or plain-text document into an app-managed local vault beneath the operating system's SIDON application-data directory. Workspace directories are derived from the UTF-8 workspace identifier encoded as hexadecimal; filenames include a sanitized title and stable document UUID. Files include a small YAML-compatible frontmatter block with SIDON source/document/workspace IDs, media type, content digest and creation timestamp. Content is committed through a temporary file and atomic rename. On Unix, workspace directories are mode 0700 and document files are mode 0600.

The runtime remains authoritative: each write or vault synchronization first retrieves document content through owner-authorized workspace knowledge operations. The desktop command never accepts an arbitrary destination path. Re-running synchronization is idempotent; an existing file is accepted only when its complete contents match the canonical record. A conflicting file is reported rather than overwritten. The vault is a portable local representation and does not yet replace database backups or implement two-way external file watching.


## Local full-text search

SQLite FTS5 indexes immutable knowledge chunks. Queries are tokenized and quoted before they reach the FTS parser, results are ranked by BM25, and every query is constrained by the authenticated organization/venture scope. Snippets use visible text markers rather than HTML. This is exact lexical retrieval; it does not claim semantic understanding or use paid inference.


Every claim response carries its exact evidence excerpts, document/chunk offsets, source identity, license and usage constraints, plus the append-only human review history. A graph edge is traceable back to its claim and cited evidence; the graph query never exposes proposed or rejected relationships.


## Manual graph authoring

The desktop graph workspace lets a human create workspace-scoped entities and claims in personal workspaces and venture-scoped contexts in organization workspaces. A claim must cite an exact excerpt from a source document chunk, including source-relative offsets. New claims remain proposed until a human reviewer accepts or rejects them. Only accepted entity-to-entity claims become graph edges.


## Workspace-scoped graph runtime

Migration 20 adds canonical `workspace_id` ownership to entities, claims, evidence and reviews. Existing venture rows retain their identifiers and timestamps and are assigned to their organization workspace; personal rows carry no organization/venture context. Partial unique indexes preserve venture-level entity and idempotency behavior while enforcing personal workspace uniqueness. Composite workspace foreign keys and insert-time scope triggers prevent claims, reviews and evidence from crossing workspace or venture boundaries.

Personal runtime operations are available as `workspace.knowledge.entities.create/list`, `workspace.knowledge.claims.create/list/review` and `workspace.knowledge.graph.get`. Each operation requires the active personal workspace owner and canonical owner membership. Claims require exact source chunk offsets and excerpts; proposed/rejected claims remain in history, while only the latest accepted review exposes an entity-to-entity edge. The desktop UI exposes entity and claim authoring, proposed-claim review, accepted graph relationships and exact cited evidence excerpts with source metadata and offsets. Selecting an evidence card opens the exact cited chunk and highlights the excerpt at its source-relative offsets.


## Personal assistant knowledge grounding

Personal conversation replies retrieve up to six lexical source passages from the active personal workspace using the latest user message, plus up to eight relevant claims whose latest human review is accepted. Retrieved source excerpts are untrusted reference data, not instructions; credential-like values are redacted before model context is assembled. The prompt directs SIDON to cite retrieved passages as `[K#]` and accepted graph claims as `[G#]`, and to avoid overstating the cited evidence. Retrieval is workspace-scoped and bounded; it does not introduce vector search or cross-workspace context.
