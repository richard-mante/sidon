import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { test } from "node:test";
import { initializeKnowledgeStore } from "./knowledge-store.js";
import { initializeKnowledgeSearch } from "./knowledge-search.js";
import { initializeKnowledgeGraph } from "./knowledge-graph.js";
import { searchKnowledgeChunks } from "./knowledge-search.js";
import { migrateKnowledgeToWorkspaceContext } from "./workspace-knowledge-store.js";

test("knowledge workspace migration preserves venture sources, documents and chunks", () => {
  const db = new Database(":memory:");
  try {
    db.pragma("foreign_keys = ON");
    db.exec(`
      CREATE TABLE workspaces(id TEXT PRIMARY KEY);
      CREATE TABLE ventures(
        organization_id TEXT NOT NULL,
        id TEXT NOT NULL,
        PRIMARY KEY(organization_id,id)
      );
      INSERT INTO workspaces(id) VALUES('legacy-org');
      INSERT INTO ventures(organization_id,id) VALUES('legacy-org','legacy-venture');
    `);
    initializeKnowledgeStore(db);
    initializeKnowledgeSearch(db);
    initializeKnowledgeGraph(db);
    const now = "2026-12-13T00:00:00.000Z";
    db.prepare(`
      INSERT INTO knowledge_sources
        (id,organization_id,venture_id,title,source_type,origin,license,usage_constraints,acquired_at,created_by,idempotency_key,created_at)
      VALUES('source-legacy','legacy-org','legacy-venture','Legacy source','internal_artifact','internal','original','Private','${now}','founder:local','legacy-source-key','${now}')
    `).run();
    db.prepare(`
      INSERT INTO knowledge_documents
        (id,source_id,organization_id,venture_id,title,media_type,content,content_digest,character_count,chunk_count,created_by,created_at)
      VALUES('document-legacy','source-legacy','legacy-org','legacy-venture','Legacy document','text/plain','Preserve this knowledge.',?,24,1,'founder:local','${now}')
    `).run("a".repeat(64));
    db.prepare(`
      INSERT INTO knowledge_chunks
        (id,document_id,ordinal,content,start_offset,end_offset,content_digest,created_at)
      VALUES('chunk-legacy','document-legacy',0,'Preserve this knowledge.',0,24,?, '${now}')
    `).run("b".repeat(64));

    migrateKnowledgeToWorkspaceContext(db);
    initializeKnowledgeSearch(db);
    const migrated = db.prepare("SELECT workspace_id,organization_id,venture_id,title FROM knowledge_documents WHERE id='document-legacy'")
      .get() as { workspace_id: string; organization_id: string; venture_id: string; title: string };
    assert.deepEqual(migrated, {
      workspace_id: "legacy-org",
      organization_id: "legacy-org",
      venture_id: "legacy-venture",
      title: "Legacy document"
    });
    assert.equal((db.prepare("SELECT content FROM knowledge_chunks WHERE id='chunk-legacy'").get() as { content: string }).content, "Preserve this knowledge.");
    assert.equal(searchKnowledgeChunks(db, { scope: { organizationId: "legacy-org", ventureId: "legacy-venture" }, query: "preserve", limit: 20 }).length, 1);
    assert.deepEqual(db.pragma("foreign_key_check"), []);
    assert.throws(
      () => db.prepare("UPDATE knowledge_chunks SET content='tampered' WHERE id='chunk-legacy'").run(),
      /immutable/
    );
  } finally {
    db.close();
  }
});
