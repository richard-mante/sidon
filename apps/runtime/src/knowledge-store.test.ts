import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { createKnowledgeDocument, initializeKnowledgeStore, listKnowledgeDocuments, listKnowledgeSources } from "./knowledge-store.js";

const scope = { organizationId: "founder", ventureId: "sandbox" };
const acquiredAt = "2026-12-07T00:00:00.000Z";

function setup() {
  const db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  db.exec(`
    CREATE TABLE ventures (
      organization_id TEXT NOT NULL,
      id TEXT NOT NULL,
      PRIMARY KEY (organization_id, id)
    );
    INSERT INTO ventures(organization_id, id) VALUES ('founder', 'sandbox');
  `);
  initializeKnowledgeStore(db);
  return db;
}

function input(content: string, idempotencyKey = randomUUID()) {
  return {
    scope,
    source: {
      title: "SIDON architecture notes",
      type: "internal_artifact",
      origin: "internal",
      owner: "SIDON",
      license: "original",
      usageConstraints: "Private to this venture; do not share externally.",
      acquiredAt
    },
    document: {
      title: "Knowledge ingestion design",
      mediaType: "text/markdown"
    },
    content,
    idempotencyKey
  };
}

test("knowledge ingestion persists a scoped source, immutable document and addressable chunks", () => {
  const db = setup();
  try {
    const markdown = "# Knowledge Universe\n\n" + "Evidence and provenance matter. ".repeat(150);
    const result = createKnowledgeDocument(db, input(markdown), "founder");

    assert.equal(result.replayed, false);
    assert.equal(result.source.scope.organizationId, scope.organizationId);
    assert.equal(result.source.scope.ventureId, scope.ventureId);
    assert.equal(result.source.documentCount, 1);
    assert.equal(result.document.sourceId, result.source.id);
    assert.equal(result.document.contentDigest.length, 64);
    assert.equal(result.document.characterCount, markdown.length);
    assert.ok(result.chunks.length > 1);
    assert.equal(result.document.chunkCount, result.chunks.length);

    for (const chunk of result.chunks) {
      assert.equal(chunk.content, markdown.slice(chunk.startOffset, chunk.endOffset));
      assert.equal(chunk.contentDigest.length, 64);
    }
    assert.equal(result.chunks[0]?.startOffset, 0);
    assert.equal(result.chunks.at(-1)?.endOffset, markdown.length);
  } finally {
    db.close();
  }
});

test("knowledge ingestion is idempotent and rejects reuse with different content", () => {
  const db = setup();
  try {
    const key = randomUUID();
    const first = createKnowledgeDocument(db, input("# Original source", key), "founder");
    const replay = createKnowledgeDocument(db, input("# Original source", key), "founder");

    assert.equal(replay.replayed, true);
    assert.equal(replay.source.id, first.source.id);
    assert.equal(replay.document.id, first.document.id);

    assert.throws(
      () => createKnowledgeDocument(db, input("# Changed source", key), "founder"),
      (error: unknown) => error instanceof Error
        && "code" in error
        && error.code === "IDEMPOTENCY_CONFLICT"
    );
  } finally {
    db.close();
  }
});

test("knowledge sources are listed only within the requested venture scope", () => {
  const db = setup();
  try {
    createKnowledgeDocument(db, input("# Venture source"), "founder");
    assert.equal(listKnowledgeSources(db, scope, 20).length, 1);
    assert.equal(listKnowledgeSources(db, { organizationId: "founder", ventureId: "other" }, 20).length, 0);
  } finally {
    db.close();
  }
});

test("knowledge source, document and chunk records are append-only", () => {
  const db = setup();
  try {
    const result = createKnowledgeDocument(db, input("# Immutable"), "founder");
    assert.throws(
      () => db.prepare("UPDATE knowledge_documents SET title='Changed' WHERE id=?").run(result.document.id),
      /immutable/
    );
    assert.throws(
      () => db.prepare("DELETE FROM knowledge_sources WHERE id=?").run(result.source.id),
      /retained/
    );
    assert.throws(
      () => db.prepare("UPDATE knowledge_chunks SET content='Changed' WHERE id=?").run(result.chunks[0]?.id),
      /immutable/
    );
  } finally {
    db.close();
  }
});

test("knowledge ingestion rejects oversized documents before persistence", () => {
  const db = setup();
  try {
    assert.throws(
      () => createKnowledgeDocument(db, input("x".repeat(8_001)), "founder")
    );
    assert.equal(listKnowledgeSources(db, scope, 20).length, 0);
  } finally {
    db.close();
  }
});

test("knowledge ingestion rejects control characters that can corrupt SQLite text and IPC framing", () => {
  const db = setup();
  try {
    assert.throws(() => createKnowledgeDocument(db, input("unsafe" + String.fromCharCode(0) + "text"), "founder"));
    assert.throws(() => createKnowledgeDocument(db, {
      ...input("# Safe content"),
      source: {
        ...input("# Safe content").source,
        usageConstraints: "invalid" + String.fromCharCode(1) + "metadata"
      }
    }, "founder"));
    assert.equal(listKnowledgeSources(db, scope, 20).length, 0);
  } finally {
    db.close();
  }
});


test("knowledge documents are listed with their source provenance and venture scope", () => {
  const db = setup();
  try {
    const created = createKnowledgeDocument(db, input("# A source-backed note"), "founder");
    const documents = listKnowledgeDocuments(db, { scope, limit: 20 });
    assert.equal(documents.length, 1);
    assert.equal(documents[0]?.id, created.document.id);
    assert.equal(documents[0]?.sourceId, created.source.id);
    assert.equal(documents[0]?.sourceTitle, created.source.title);
    assert.equal(documents[0]?.sourceLicense, created.source.license);
    assert.equal(documents[0]?.sourceUsageConstraints, created.source.usageConstraints);
    assert.equal(listKnowledgeDocuments(db, { scope: { organizationId: "founder", ventureId: "other" }, limit: 20 }).length, 0);
  } finally {
    db.close();
  }
});
