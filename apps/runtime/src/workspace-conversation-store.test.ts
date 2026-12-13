import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { openRuntimeDatabase } from "./database.js";
import {
  appendWorkspaceConversationMessage,
  createWorkspaceConversation,
  getWorkspaceConversation,
  listWorkspaceConversationMessages,
  listWorkspaceConversations,
  migrateConversationsToWorkspaceContext
} from "./workspace-conversation-store.js";
import { createPersonalWorkspace } from "./workspace-membership-registry.js";

test("personal conversations are workspace-isolated, idempotent and retain messages", () => {
  const directory = mkdtempSync(join(tmpdir(), "sidon-personal-conversations-"));
  const db = openRuntimeDatabase(join(directory, "runtime.sqlite"));
  try {
    const owner = { type: "founder" as const, id: "founder:local" };
    const workspace = createPersonalWorkspace(db, owner, "Personal Space");
    const input = {
      workspaceId: workspace.id,
      title: "Plan my week",
      idempotencyKey: "eb9dfaf5-2d5e-4e1f-b0d8-61d98cb2d34d"
    };
    const first = createWorkspaceConversation(db, input, owner.id);
    const replay = createWorkspaceConversation(db, input, owner.id);
    assert.equal(first.replayed, false);
    assert.equal(replay.replayed, true);
    assert.equal(replay.conversation.id, first.conversation.id);
    assert.equal(first.conversation.workspaceId, workspace.id);
    assert.equal(getWorkspaceConversation(db, "another-personal-workspace", first.conversation.id), null);

    const messageInput = {
      conversationId: first.conversation.id,
      content: "Help me prioritise the week.",
      idempotencyKey: "58bc3ad9-8c1e-4bb7-b8c1-85d1b4c04b68"
    };
    const message = appendWorkspaceConversationMessage(db, messageInput, owner.id);
    const messageReplay = appendWorkspaceConversationMessage(db, messageInput, owner.id);
    assert.equal(message.replayed, false);
    assert.equal(messageReplay.replayed, true);
    assert.equal(message.message.id, messageReplay.message.id);
    assert.equal(listWorkspaceConversationMessages(db, first.conversation.id, 50).length, 1);
    assert.equal(listWorkspaceConversations(db, workspace.id, 50)[0]?.messageCount, 1);
    assert.equal(listWorkspaceConversations(db, "another-personal-workspace", 50).length, 0);
    assert.throws(
      () => createWorkspaceConversation(db, { ...input, title: "Different title" }, owner.id),
      /IDEMPOTENCY_CONFLICT/
    );
    assert.deepEqual(db.pragma("foreign_key_check"), []);
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});


test("conversation workspace migration preserves existing venture conversations and messages", () => {
  const db = new Database(":memory:");
  try {
    db.pragma("foreign_keys = ON");
    db.exec(`
      CREATE TABLE workspaces(id TEXT PRIMARY KEY);
      CREATE TABLE ventures(
        organization_id TEXT NOT NULL,
        id TEXT NOT NULL,
        PRIMARY KEY(organization_id, id)
      );
      CREATE TABLE conversations (
        id TEXT PRIMARY KEY,
        organization_id TEXT NOT NULL,
        venture_id TEXT NOT NULL,
        target_type TEXT NOT NULL CHECK(target_type IN ('central','venture','department','agent')),
        target_id TEXT,
        title TEXT NOT NULL,
        created_by TEXT NOT NULL,
        idempotency_key TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(organization_id, idempotency_key),
        FOREIGN KEY(organization_id, venture_id) REFERENCES ventures(organization_id, id),
        CHECK(
          (target_type IN ('central','venture') AND target_id IS NULL) OR
          (target_type IN ('department','agent') AND target_id IS NOT NULL)
        )
      );
      CREATE TABLE conversation_messages (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL REFERENCES conversations(id),
        role TEXT NOT NULL CHECK(role IN ('user','assistant','agent','system')),
        content TEXT NOT NULL CHECK(length(content) BETWEEN 1 AND 16000),
        author_id TEXT NOT NULL,
        idempotency_key TEXT NOT NULL,
        created_at TEXT NOT NULL,
        UNIQUE(conversation_id, idempotency_key)
      );
      INSERT INTO workspaces(id) VALUES('org-legacy');
      INSERT INTO ventures(organization_id,id) VALUES('org-legacy','venture-legacy');
      INSERT INTO conversations
        (id,organization_id,venture_id,target_type,target_id,title,created_by,idempotency_key,created_at,updated_at)
      VALUES
        ('conversation-legacy','org-legacy','venture-legacy','central',NULL,'Legacy thread','founder:local','legacy-key','2026-12-13T00:00:00.000Z','2026-12-13T00:00:00.000Z');
      INSERT INTO conversation_messages
        (id,conversation_id,role,content,author_id,idempotency_key,created_at)
      VALUES
        ('message-legacy','conversation-legacy','user','Keep this message','founder:local','message-key','2026-12-13T00:00:00.000Z');
    `);

    migrateConversationsToWorkspaceContext(db);
    const conversation = db.prepare("SELECT workspace_id, organization_id, venture_id, title FROM conversations WHERE id='conversation-legacy'")
      .get() as { workspace_id: string; organization_id: string; venture_id: string; title: string };
    assert.deepEqual(conversation, {
      workspace_id: "org-legacy",
      organization_id: "org-legacy",
      venture_id: "venture-legacy",
      title: "Legacy thread"
    });
    assert.equal(
      (db.prepare("SELECT content FROM conversation_messages WHERE id='message-legacy'").get() as { content: string }).content,
      "Keep this message"
    );
    assert.deepEqual(db.pragma("foreign_key_check"), []);
    assert.throws(
      () => db.prepare("DELETE FROM conversation_messages WHERE id='message-legacy'").run(),
      /append-only/
    );
  } finally {
    db.close();
  }
});
