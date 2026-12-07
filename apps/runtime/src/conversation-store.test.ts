import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { openRuntimeDatabase } from "./database.js";
import { appendTrustedConversationReply, appendUserConversationMessage, createConversation } from "./conversation-store.js";

test("conversation messages are append-only and conversation records cannot be deleted", () => {
  const directory = mkdtempSync(join(tmpdir(), "sidon-conversation-store-"));
  const db = openRuntimeDatabase(join(directory, "runtime.sqlite"));
  try {
    const created = createConversation(db, {
      scope: { organizationId: "founder", ventureId: "sandbox" },
      target: { type: "central" },
      title: "Immutable history",
      idempotencyKey: randomUUID()
    }, "founder:local");
    const message = appendUserConversationMessage(db, {
      conversationId: created.conversation.id,
      content: "Keep a reliable record.",
      idempotencyKey: randomUUID()
    }, "founder:local");

    assert.throws(() => db.prepare("UPDATE conversation_messages SET content='changed' WHERE id=?").run(message.message.id), /append-only/);
    assert.throws(() => db.prepare("DELETE FROM conversation_messages WHERE id=?").run(message.message.id), /append-only/);
    assert.throws(() => db.prepare("DELETE FROM conversations WHERE id=?").run(created.conversation.id), /cannot be deleted/);
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test("conversation creation rejects targets without a stable department or agent identifier", () => {
  const directory = mkdtempSync(join(tmpdir(), "sidon-conversation-store-"));
  const db = openRuntimeDatabase(join(directory, "runtime.sqlite"));
  try {
    assert.throws(() => createConversation(db, {
      scope: { organizationId: "founder", ventureId: "sandbox" },
      target: { type: "agent" },
      idempotencyKey: randomUUID()
    }, "founder:local"));
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});


test("trusted assistant replies are attributed to their local model and are idempotent", () => {
  const directory = mkdtempSync(join(tmpdir(), "sidon-conversation-store-"));
  const db = openRuntimeDatabase(join(directory, "runtime.sqlite"));
  try {
    const conversation = createConversation(db, {
      scope: { organizationId: "founder", ventureId: "sandbox" },
      target: { type: "central" },
      idempotencyKey: randomUUID()
    }, "founder:local").conversation;
    const user = appendUserConversationMessage(db, {
      conversationId: conversation.id,
      content: "What should I build next?",
      idempotencyKey: randomUUID()
    }, "founder:local").message;
    const input = {
      conversationId: conversation.id,
      userMessageId: user.id,
      content: "Let's compare the strongest opportunities first.",
      modelId: "qwen3:8b"
    };
    const first = appendTrustedConversationReply(db, input);
    const replay = appendTrustedConversationReply(db, input);
    assert.equal(first.message.role, "assistant");
    assert.equal(first.message.authorId, "model:ollama:qwen3:8b");
    assert.equal(first.replayed, false);
    assert.equal(replay.replayed, true);
    assert.equal(replay.message.id, first.message.id);
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
