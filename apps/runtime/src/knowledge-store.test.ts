import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { openRuntimeDatabase } from "./database.js";
import {
  createKnowledgeSource,
  getApprovedKnowledgeChunks,
  getKnowledgeSourceContent,
  KnowledgeStoreError,
  listKnowledgeSources,
  reviewKnowledgeSource,
  saveKnowledgeEmbeddings,
  searchKnowledgeFullText,
  searchKnowledgeSemantic
} from "./knowledge-store.js";

function withDatabase(run: (db: ReturnType<typeof openRuntimeDatabase>) => void) {
  const directory = mkdtempSync(join(tmpdir(), "sidon-knowledge-store-"));
  const db = openRuntimeDatabase(join(directory, "runtime.sqlite"));
  try {
    run(db);
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
}

function createApprovedSource(db: ReturnType<typeof openRuntimeDatabase>, content = "SIDON uses provenance-backed semantic retrieval to connect source documents with useful knowledge.") {
  const created = createKnowledgeSource(db, {
    scope: { organizationId: "founder", ventureId: "sandbox" },
    sourceType: "documentation",
    title: "Knowledge retrieval notes",
    content,
    uri: "https://example.test/knowledge-notes",
    license: "CC-BY-4.0",
    idempotencyKey: randomUUID()
  }, "founder:local");
  const approved = reviewKnowledgeSource(db, {
    scope: { organizationId: "founder", ventureId: "sandbox" },
    sourceId: created.source.id,
    decision: "approved",
    reason: "Source and license reviewed."
  }, "founder:local");
  return { source: approved, chunks: getApprovedKnowledgeChunks(db, { organizationId: "founder", ventureId: "sandbox" }, created.source.id) };
}

test("Knowledge source creation is idempotent and preserves source provenance", () => {
  withDatabase(db => {
    const payload = {
      scope: { organizationId: "founder", ventureId: "sandbox" },
      sourceType: "paper",
      title: "A research paper",
      content: "# Research\n\nA source with explicit provenance.",
      uri: "https://example.test/paper",
      license: "CC-BY-4.0",
      idempotencyKey: randomUUID()
    };
    const first = createKnowledgeSource(db, payload, "founder:local");
    const replay = createKnowledgeSource(db, payload, "founder:local");
    assert.equal(first.replayed, false);
    assert.equal(replay.replayed, true);
    assert.equal(replay.source.id, first.source.id);
    assert.equal(first.source.reviewStatus, "pending_review");
    assert.equal(first.source.sourceType, "paper");
    assert.equal(first.source.license, "CC-BY-4.0");
    assert.ok(first.source.sourceHash.length === 64);
    assert.ok(first.source.chunkCount >= 1);
    const detail = getKnowledgeSourceContent(db, payload.scope, first.source.id);
    assert.equal(detail?.content, payload.content);
    assert.equal(detail?.source.uri, payload.uri);
  });
});

test("Knowledge full-text retrieval excludes pending and rejected sources until approved", () => {
  withDatabase(db => {
    const created = createKnowledgeSource(db, {
      scope: { organizationId: "founder", ventureId: "sandbox" },
      sourceType: "note",
      title: "Unreviewed note",
      content: "Provenance is required for trustworthy knowledge retrieval.",
      idempotencyKey: randomUUID()
    }, "founder:local");
    const pendingResults = searchKnowledgeFullText(db, { organizationId: "founder", ventureId: "sandbox" }, "provenance trustworthy", 10);
    assert.equal(pendingResults.length, 0);

    reviewKnowledgeSource(db, {
      scope: { organizationId: "founder", ventureId: "sandbox" },
      sourceId: created.source.id,
      decision: "approved",
      reason: "Checked the source."
    }, "founder:local");
    const approvedResults = searchKnowledgeFullText(db, { organizationId: "founder", ventureId: "sandbox" }, "provenance trustworthy", 10);
    assert.equal(approvedResults.length, 1);
    assert.equal(approvedResults[0]?.sourceId, created.source.id);
    assert.equal(approvedResults[0]?.matchType, "full_text");
    assert.match(approvedResults[0]?.content ?? "", /Provenance/);

    reviewKnowledgeSource(db, {
      scope: { organizationId: "founder", ventureId: "sandbox" },
      sourceId: created.source.id,
      decision: "archived",
      reason: "This version is superseded."
    }, "founder:local");
    assert.equal(searchKnowledgeFullText(db, { organizationId: "founder", ventureId: "sandbox" }, "provenance trustworthy", 10).length, 0);
  });
});

test("Knowledge chunking preserves source offsets and overlapping content", () => {
  withDatabase(db => {
    const content = Array.from({ length: 180 }, (_, index) => `Paragraph ${index}: traceable source evidence for the Knowledge Universe.`).join("\n\n");
    const created = createKnowledgeSource(db, {
      scope: { organizationId: "founder", ventureId: "sandbox" },
      sourceType: "book",
      title: "Long reference",
      content,
      idempotencyKey: randomUUID()
    }, "founder:local");
    const chunks = db.prepare("SELECT ordinal, content, start_offset, end_offset FROM knowledge_chunks WHERE source_id=? ORDER BY ordinal").all(created.source.id) as Array<{ ordinal: number; content: string; start_offset: number; end_offset: number }>;
    assert.ok(chunks.length > 1);
    for (const chunk of chunks) {
      assert.equal(content.slice(chunk.start_offset, chunk.end_offset), chunk.content);
      assert.ok(chunk.content.length <= 1800);
    }
    assert.equal(chunks[0]?.ordinal, 0);
    assert.ok(chunks[1]!.start_offset < chunks[0]!.end_offset);
  });
});

test("Knowledge embeddings are scoped, dimension-checked and used for semantic ranking", () => {
  withDatabase(db => {
    const { source, chunks } = createApprovedSource(db, "First chunk about venture operations and approvals. Second chunk about knowledge graph retrieval and semantic search.");
    assert.equal(chunks.length, 1);
    const chunk = chunks[0]!;
    const count = saveKnowledgeEmbeddings(db, {
      scope: { organizationId: "founder", ventureId: "sandbox" },
      sourceId: source.id,
      providerType: "ollama",
      modelId: "ollama/nomic-embed-text",
      embeddings: [{ chunkId: chunk.id, vector: [1, 0, 0] }]
    }, "founder:local");
    assert.equal(count, 1);
    const results = searchKnowledgeSemantic(
      db,
      { organizationId: "founder", ventureId: "sandbox" },
      "ollama",
      "ollama/nomic-embed-text",
      [0.9, 0.1, 0],
      5
    );
    assert.equal(results.length, 1);
    assert.equal(results[0]?.matchType, "semantic");
    assert.ok((results[0]?.score ?? 0) > 0.9);
    assert.equal(listKnowledgeSources(db, { organizationId: "founder", ventureId: "sandbox" }, 10)[0]?.embeddingModels[0], "ollama/ollama/nomic-embed-text");
  });
});

test("Knowledge indexing requires an approved source and complete vectors", () => {
  withDatabase(db => {
    const pending = createKnowledgeSource(db, {
      scope: { organizationId: "founder", ventureId: "sandbox" },
      sourceType: "note",
      title: "Pending",
      content: "A pending source must not be indexed.",
      idempotencyKey: randomUUID()
    }, "founder:local");
    assert.throws(
      () => getApprovedKnowledgeChunks(db, { organizationId: "founder", ventureId: "sandbox" }, pending.source.id),
      (error: unknown) => error instanceof KnowledgeStoreError && error.code === "KNOWLEDGE_SOURCE_NOT_APPROVED"
    );

    const { source, chunks } = createApprovedSource(db);
    assert.throws(
      () => saveKnowledgeEmbeddings(db, {
        scope: { organizationId: "founder", ventureId: "sandbox" },
        sourceId: source.id,
        providerType: "ollama",
        modelId: "ollama/nomic-embed-text",
        embeddings: []
      }, "founder:local"),
      (error: unknown) => error instanceof KnowledgeStoreError && error.code === "KNOWLEDGE_EMBEDDING_INVALID"
    );
    assert.throws(
      () => saveKnowledgeEmbeddings(db, {
        scope: { organizationId: "founder", ventureId: "sandbox" },
        sourceId: source.id,
        providerType: "ollama",
        modelId: "ollama/nomic-embed-text",
        embeddings: [{ chunkId: chunks[0]!.id, vector: [1, 2] }, { chunkId: "foreign-chunk", vector: [1, 2] }]
      }, "founder:local"),
      (error: unknown) => error instanceof KnowledgeStoreError && error.code === "KNOWLEDGE_EMBEDDING_INVALID"
    );
  });
});

test("Knowledge source review and event history reject invalid transitions and mutation", () => {
  withDatabase(db => {
    const created = createKnowledgeSource(db, {
      scope: { organizationId: "founder", ventureId: "sandbox" },
      sourceType: "note",
      title: "Review transitions",
      content: "Source review should be auditable.",
      idempotencyKey: randomUUID()
    }, "founder:local");
    reviewKnowledgeSource(db, {
      scope: { organizationId: "founder", ventureId: "sandbox" },
      sourceId: created.source.id,
      decision: "approved",
      reason: "Approved."
    }, "founder:local");
    assert.throws(
      () => reviewKnowledgeSource(db, {
        scope: { organizationId: "founder", ventureId: "sandbox" },
        sourceId: created.source.id,
        decision: "rejected",
        reason: "This is a conflicting decision."
      }, "founder:local"),
      (error: unknown) => error instanceof KnowledgeStoreError && error.code === "KNOWLEDGE_REVIEW_CONFLICT"
    );
    assert.throws(
      () => db.prepare("DELETE FROM knowledge_events").run(),
      /append-only/
    );
  });
});
