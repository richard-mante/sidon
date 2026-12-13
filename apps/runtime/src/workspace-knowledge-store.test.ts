import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { openRuntimeDatabase } from "./database.js";
import { createPersonalWorkspace } from "./workspace-membership-registry.js";
import {
  createWorkspaceKnowledgeDocument,
  getWorkspaceKnowledgeDocumentContent,
  listWorkspaceKnowledgeDocumentIds,
  listWorkspaceKnowledgeSources,
  searchWorkspaceKnowledge
} from "./workspace-knowledge-store.js";

test("personal knowledge sources are workspace-isolated, searchable and idempotent", () => {
  const directory = mkdtempSync(join(tmpdir(), "sidon-personal-knowledge-"));
  const db = openRuntimeDatabase(join(directory, "runtime.sqlite"));
  try {
    const workspace = createPersonalWorkspace(db, { type: "founder", id: "founder:local" }, "Knowledge Space");
    const input = {
      workspaceId: workspace.id,
      source: {
        title: "Personal operating notes",
        type: "internal_artifact",
        origin: "internal",
        owner: "Founder",
        license: "original",
        usageConstraints: "Private to this personal workspace.",
        acquiredAt: "2026-12-13T00:00:00.000Z"
      },
      document: { title: "Learning plan", mediaType: "text/markdown" },
      content: "# Learning plan\n\nBuild a durable personal knowledge system for research, projects and learning.",
      idempotencyKey: "0d6eec08-2b3a-4a85-96d6-4e2ef4d1b1df"
    };
    const first = createWorkspaceKnowledgeDocument(db, input, "founder:local");
    const replay = createWorkspaceKnowledgeDocument(db, input, "founder:local");
    assert.equal(first.replayed, false);
    assert.equal(replay.replayed, true);
    assert.equal(first.source.workspaceId, workspace.id);
    assert.equal(first.document.workspaceId, workspace.id);
    assert.equal(first.chunks.length, 1);
    assert.deepEqual(listWorkspaceKnowledgeDocumentIds(db, { workspaceId: workspace.id, limit: 50 }), [first.document.id]);
    assert.equal(getWorkspaceKnowledgeDocumentContent(db, workspace.id, first.document.id)?.content, input.content);
    assert.equal(getWorkspaceKnowledgeDocumentContent(db, "another-workspace", first.document.id), null);
    assert.equal(listWorkspaceKnowledgeSources(db, { workspaceId: workspace.id, limit: 50 }).length, 1);
    const results = searchWorkspaceKnowledge(db, { workspaceId: workspace.id, query: "personal knowledge", limit: 20 });
    assert.equal(results.length, 1);
    assert.match(results[0]!.snippet, /personal/i);
    assert.equal(searchWorkspaceKnowledge(db, { workspaceId: "another-workspace", query: "personal knowledge", limit: 20 }).length, 0);
    assert.throws(
      () => createWorkspaceKnowledgeDocument(db, { ...input, document: { title: "Different title", mediaType: "text/markdown" } }, "founder:local"),
      /IDEMPOTENCY_CONFLICT/
    );
    assert.deepEqual(db.pragma("foreign_key_check"), []);
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
