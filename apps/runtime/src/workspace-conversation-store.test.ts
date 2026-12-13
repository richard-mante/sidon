import assert from "node:assert/strict";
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
  listWorkspaceConversations
} from "./workspace-conversation-store.js";
import { createPersonalWorkspace } from "./workspace-membership-registry.js";

test("personal conversations are workspace-isolated, idempotent and retain messages", () => {
  const directory = mkdtempSync(join(tmpdir(), "sidon-personal-conversations-"));
  const db = openRuntimeDatabase(join(directory, "runtime.sqlite"));
  try {
    const owner = { type: "founder" as const, id: "founder:local" };
    const workspace = createPersonalWorkspace(db, owner, "Personal Space");
    const otherWorkspace = createPersonalWorkspace(db, { type: "human", id: "human:second" }, "Other Space");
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
    assert.equal(getWorkspaceConversation(db, otherWorkspace.id, first.conversation.id), null);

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
    assert.equal(listWorkspaceConversations(db, otherWorkspace.id, 50).length, 0);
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
