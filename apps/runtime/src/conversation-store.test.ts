import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { openRuntimeDatabase } from "./database.js";
import { appendUserConversationMessage, createConversation } from "./conversation-store.js";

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
