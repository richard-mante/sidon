import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { createKnowledgeDocument, initializeKnowledgeStore } from "./knowledge-store.js";
import { initializeKnowledgeSearch, searchKnowledgeChunks } from "./knowledge-search.js";

const scope = { organizationId: "founder", ventureId: "sandbox" };
const acquiredAt = "2026-12-07T00:00:00.000Z";

function setup() {
  const db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  db.exec(\`
    CREATE TABLE ventures (organization_id TEXT NOT NULL, id TEXT NOT NULL, PRIMARY KEY (organization_id, id));
    INSERT INTO ventures(organization_id, id) VALUES ('founder', 'sandbox');
    INSERT INTO ventures(organization_id, id) VALUES ('founder', 'private');
  \`);
  initializeKnowledgeStore(db);
  initializeKnowledgeSearch(db);
  return db;
}

function input(content: string, ventureId = scope.ventureId) {
  return {
    scope: { organizationId: scope.organizationId, ventureId },
    source: {
      title: "SIDON architecture notes", type: "internal_artifact", origin: "internal",
      owner: "SIDON", license: "original",
      usageConstraints: "Private to this venture; do not share externally.", acquiredAt
    },
    document: { title: "Knowledge search design", mediaType: "text/markdown" },
    content, idempotencyKey: randomUUID()
  };
}

test("full-text search returns matching source-backed chunks with text markers", () => {
  const db = setup();
  try {
    const content = "# Runtime Architecture\n\nThe durable runtime uses SQLite checkpoints and supervised local execution.\n";
    const ingested = createKnowledgeDocument(db, input(content), "founder");
    const results = searchKnowledgeChunks(db, { scope, query: "durable runtime SQLite", limit: 10 });
    assert.equal(results.length, 1);
    assert.equal(results[0]?.documentId, ingested.document.id);
    assert.equal(results[0]?.sourceId, ingested.source.id);
    assert.match(results[0]?.snippet ?? "", /‹durable›/);
    assert.match(results[0]?.snippet ?? "", /‹runtime›/);
  } finally { db.close(); }
});

test("full-text search cannot return chunks from another venture", () => {
  const db = setup();
  try {
    createKnowledgeDocument(db, input("Private project keyword: amber-orchid", "private"), "founder");
    createKnowledgeDocument(db, input("Public project notes: amber-orchid"), "founder");
    const results = searchKnowledgeChunks(db, { scope, query: "amber orchid", limit: 10 });
    assert.equal(results.length, 1);
    assert.equal(results[0]?.documentTitle, "Knowledge search design");
  } finally { db.close(); }
});

test("full-text search bounds results and rejects empty or punctuation-only queries", () => {
  const db = setup();
  try {
    createKnowledgeDocument(db, input("alpha beta gamma delta"), "founder");
    assert.equal(searchKnowledgeChunks(db, { scope, query: "alpha", limit: 1 }).length, 1);
    assert.throws(() => searchKnowledgeChunks(db, { scope, query: "!!!", limit: 10 }));
    assert.throws(() => searchKnowledgeChunks(db, { scope, query: "", limit: 10 }));
  } finally { db.close(); }
});

test("search terms are treated as literals rather than raw FTS operators", () => {
  const db = setup();
  try {
    createKnowledgeDocument(db, input("SQLite OR NEAR search is a literal text example."), "founder");
    const results = searchKnowledgeChunks(db, { scope, query: '"SQLite" OR NEAR(search)', limit: 10 });
    assert.equal(results.length, 1);
  } finally { db.close(); }
});
