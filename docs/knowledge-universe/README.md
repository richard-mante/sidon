# Knowledge Universe

**Status:** Product direction accepted; source-vault and initial retrieval implementation in progress.

Knowledge Universe is SIDON's first-class knowledge environment: a provenance-aware knowledge system with an interactive, Obsidian-inspired graph interface. It makes the knowledge SIDON acquires, creates, validates and uses inspectable by the founder. It is a primary perspective inside each Venture Environment, not an isolated knowledge-management application. Its product interaction, visual and conversational context follow [Founder Experience Architecture](../product/experience-architecture.md).

The graph is not a decorative visualization and must never be populated with fabricated relationships merely to look dense. It is connected to Operations Universe through stable references, while knowledge claims and operational state remain separate canonical domains. Every displayed node and edge must resolve to stored records, evidence and access scope.


## Current implementation status

The first source-vault and retrieval slice is now being implemented on top of the runtime's SQLite database:

- Venture-scoped source records retain source type, title, original URI, license/usage note, SHA-256 content digest, creator and review status.
- Original Markdown/text is stored immutably. Deterministic overlapping chunks preserve exact character offsets back to the original document.
- Full-text retrieval uses SQLite FTS5 and returns source title, license, chunk text and source offsets. Only founder-approved sources are searchable.
- Indexing is a separate operation and is blocked until the source is approved. Index events record provider, model, dimensions and chunk count.
- Embeddings are stored as replaceable derived records in SQLite, not as canonical knowledge. The first semantic index uses JSON vectors and cosine similarity; this is a deliberately simple initial implementation, not a commitment to a dedicated vector database.
- Local Ollama embeddings use the local `/api/embed` endpoint. Hosted NVIDIA Embed 1B/8B is available only after explicit per-operation cloud consent. Search must use the same provider/model used to index the source; there is no automatic provider fallback.
- The NVIDIA Rerank 8B adapter can reorder hybrid search candidates after a separate explicit cloud-consent step. Nemotron Parse, PaliGemma, Content Safety and Kumo are available as task-specific runtime/native adapters but are not yet orchestrated into Knowledge ingestion. Content Safety remains advisory.
- A bounded 20 MiB local runtime frame supports multimodal/document payloads; operation schemas impose tighter per-task limits.

**Not implemented yet:** canonical concepts/entities/claims/relationships, graph traversal, automated extraction and entity resolution, PDF/file import and page rendering, source deletion/retention workflow, automated entity/relationship extraction, retrieval-use trace events and graph visualization. The current UI is a source vault and retrieval workspace, not the finished graph. Never fabricate graph nodes or edges to fill the space.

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

**Stage A — contracts and local source vault (in progress)**
- Implemented first slice: scoped source records, immutable Markdown/text, content hashes, chunk offsets, review lifecycle, append-only source events and FTS5 search.
- Remaining: typed entity/relationship/evidence contracts, import/export, deletion/retention semantics and file-backed original storage.
- Acceptance: every record is attributable, scoped, exportable and traceable to an original source or an explicitly labeled internal artifact.

**Stage B — canonical graph and search**
- Persist typed nodes and evidence-backed relationships using the selected local persistence backend.
- Add exact/full-text search and graph traversal before introducing embeddings.
- Acceptance: graph queries are scope-safe; every visible edge opens its supporting evidence; contradictory and superseded claims remain inspectable.

**Stage C — semantic index and retrieval (initial slice in progress)**
- Implemented first slice: local Ollama and consent-gated NVIDIA embeddings, SQLite vector records and cosine-similarity search tied to the exact provider/model used for indexing.
- Remaining: evaluate embedding quality on SIDON tasks and Zorin hardware, improve reranker candidate selection, add re-indexing/version management, deletion propagation and retrieval evaluation.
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
