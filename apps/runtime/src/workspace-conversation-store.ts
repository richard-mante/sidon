import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import {
  conversationMessageSchema,
  type ConversationMessage
} from "@sidon/contracts";

type Row = Record<string, unknown>;

export type WorkspaceConversationRecord = {
  id: string;
  workspaceId: string;
  title: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  lastMessageAt?: string;
  lastMessagePreview?: string;
};

function mapWorkspaceConversation(row: Row): WorkspaceConversationRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    title: String(row.title),
    createdBy: String(row.created_by),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    messageCount: Number(row.message_count ?? 0),
    ...(row.last_message_at ? { lastMessageAt: String(row.last_message_at) } : {}),
    ...(row.last_message_preview ? { lastMessagePreview: String(row.last_message_preview) } : {})
  };
}

function conversationRow(db: Database.Database, conversationId: string): Row | undefined {
  return db.prepare(`
    SELECT c.*,
      (SELECT COUNT(*) FROM conversation_messages m WHERE m.conversation_id=c.id) AS message_count,
      (SELECT m.created_at FROM conversation_messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC, m.id DESC LIMIT 1) AS last_message_at,
      (SELECT substr(m.content, 1, 240) FROM conversation_messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC, m.id DESC LIMIT 1) AS last_message_preview
    FROM conversations c
    WHERE c.id=? AND c.organization_id IS NULL AND c.venture_id IS NULL
  `).get(conversationId) as Row | undefined;
}

/** Migration 18: attach all conversations to a workspace while preserving venture history. */
export function migrateConversationsToWorkspaceContext(db: Database.Database): void {
  db.exec(`
    CREATE TABLE conversations_workspace_migrated (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id),
      organization_id TEXT,
      venture_id TEXT,
      target_type TEXT NOT NULL CHECK(target_type IN ('central','venture','department','agent')),
      target_id TEXT,
      title TEXT NOT NULL,
      created_by TEXT NOT NULL,
      idempotency_key TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      CHECK (
        (organization_id IS NULL AND venture_id IS NULL)
        OR (organization_id IS NOT NULL AND venture_id IS NOT NULL)
      ),
      FOREIGN KEY(organization_id, venture_id) REFERENCES ventures(organization_id, id),
      CHECK(
        (target_type IN ('central','venture') AND target_id IS NULL) OR
        (target_type IN ('department','agent') AND target_id IS NOT NULL)
      )
    );
    INSERT INTO conversations_workspace_migrated
      (id, workspace_id, organization_id, venture_id, target_type, target_id, title, created_by, idempotency_key, created_at, updated_at)
    SELECT id, organization_id, organization_id, venture_id, target_type, target_id, title, created_by, idempotency_key, created_at, updated_at
    FROM conversations;

    CREATE TABLE conversation_messages_workspace_migrated (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL REFERENCES conversations_workspace_migrated(id),
      role TEXT NOT NULL CHECK(role IN ('user','assistant','agent','system')),
      content TEXT NOT NULL CHECK(length(content) BETWEEN 1 AND 16000),
      author_id TEXT NOT NULL,
      idempotency_key TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(conversation_id, idempotency_key)
    );
    INSERT INTO conversation_messages_workspace_migrated
      (id, conversation_id, role, content, author_id, idempotency_key, created_at)
    SELECT id, conversation_id, role, content, author_id, idempotency_key, created_at
    FROM conversation_messages;

    DROP TABLE conversation_messages;
    DROP TABLE conversations;
    ALTER TABLE conversations_workspace_migrated RENAME TO conversations;
    ALTER TABLE conversation_messages_workspace_migrated RENAME TO conversation_messages;

    CREATE UNIQUE INDEX conversations_legacy_idempotency_idx
      ON conversations(organization_id, idempotency_key)
      WHERE organization_id IS NOT NULL;
    CREATE UNIQUE INDEX conversations_workspace_idempotency_idx
      ON conversations(workspace_id, idempotency_key)
      WHERE organization_id IS NULL;
    CREATE INDEX conversations_scope_updated_idx
      ON conversations(organization_id, venture_id, updated_at DESC);
    CREATE INDEX conversations_workspace_updated_idx
      ON conversations(workspace_id, updated_at DESC);
    CREATE INDEX conversation_messages_history_idx
      ON conversation_messages(conversation_id, created_at, id);
    CREATE TRIGGER conversation_messages_no_update
      BEFORE UPDATE ON conversation_messages BEGIN
        SELECT RAISE(ABORT, 'conversation messages are append-only');
      END;
    CREATE TRIGGER conversation_messages_no_delete
      BEFORE DELETE ON conversation_messages BEGIN
        SELECT RAISE(ABORT, 'conversation messages are append-only');
      END;
    CREATE TRIGGER conversations_no_delete
      BEFORE DELETE ON conversations BEGIN
        SELECT RAISE(ABORT, 'conversation history cannot be deleted');
      END;
  `);
  const violations = db.pragma("foreign_key_check") as unknown[];
  if (violations.length > 0) {
    throw new Error("Conversation workspace migration produced an invalid workspace or message reference.");
  }
}

export function createWorkspaceConversation(
  db: Database.Database,
  input: { workspaceId: string; title: string; idempotencyKey: string },
  actorId: string
): { conversation: WorkspaceConversationRecord; replayed: boolean } {
  const existing = db.prepare(`
    SELECT * FROM conversations WHERE workspace_id=? AND organization_id IS NULL AND idempotency_key=?
  `).get(input.workspaceId, input.idempotencyKey) as Row | undefined;
  if (existing) {
    if (String(existing.title) !== input.title || String(existing.created_by) !== actorId) {
      throw new Error("IDEMPOTENCY_CONFLICT");
    }
    return { conversation: mapWorkspaceConversation(conversationRow(db, String(existing.id))!), replayed: true };
  }
  const id = randomUUID();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO conversations
      (id, workspace_id, organization_id, venture_id, target_type, target_id, title, created_by, idempotency_key, created_at, updated_at)
    VALUES(?,?,NULL,NULL,'central',NULL,?,?,?,?,?)
  `).run(id, input.workspaceId, input.title, actorId, input.idempotencyKey, now, now);
  return { conversation: mapWorkspaceConversation(conversationRow(db, id)!), replayed: false };
}

export function listWorkspaceConversations(
  db: Database.Database,
  workspaceId: string,
  limit: number
): WorkspaceConversationRecord[] {
  const rows = db.prepare(`
    SELECT c.*,
      (SELECT COUNT(*) FROM conversation_messages m WHERE m.conversation_id=c.id) AS message_count,
      (SELECT m.created_at FROM conversation_messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC, m.id DESC LIMIT 1) AS last_message_at,
      (SELECT substr(m.content, 1, 240) FROM conversation_messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC, m.id DESC LIMIT 1) AS last_message_preview
    FROM conversations c
    WHERE c.workspace_id=? AND c.organization_id IS NULL AND c.venture_id IS NULL
    ORDER BY c.updated_at DESC, c.id DESC LIMIT ?
  `).all(workspaceId, limit) as Row[];
  return rows.map(mapWorkspaceConversation);
}

export function getWorkspaceConversation(
  db: Database.Database,
  workspaceId: string,
  conversationId: string
): WorkspaceConversationRecord | null {
  const row = conversationRow(db, conversationId);
  return row && String(row.workspace_id) === workspaceId ? mapWorkspaceConversation(row) : null;
}

export function listWorkspaceConversationMessages(
  db: Database.Database,
  conversationId: string,
  limit: number
): ConversationMessage[] {
  const rows = db.prepare(`
    SELECT * FROM (
      SELECT * FROM conversation_messages WHERE conversation_id=?
      ORDER BY created_at DESC, id DESC LIMIT ?
    ) ORDER BY created_at ASC, id ASC
  `).all(conversationId, limit) as Row[];
  return rows.map(row => conversationMessageSchema.parse({
    id: String(row.id),
    conversationId: String(row.conversation_id),
    role: String(row.role),
    content: String(row.content),
    authorId: String(row.author_id),
    createdAt: String(row.created_at)
  }));
}

export function appendWorkspaceConversationMessage(
  db: Database.Database,
  input: { conversationId: string; content: string; idempotencyKey: string },
  actorId: string
): { message: ConversationMessage; replayed: boolean } {
  const existing = db.prepare("SELECT * FROM conversation_messages WHERE conversation_id=? AND idempotency_key=?")
    .get(input.conversationId, input.idempotencyKey) as Row | undefined;
  if (existing) {
    if (String(existing.content) !== input.content || String(existing.author_id) !== actorId || String(existing.role) !== "user") {
      throw new Error("IDEMPOTENCY_CONFLICT");
    }
    return { message: conversationMessageSchema.parse({
      id: String(existing.id), conversationId: String(existing.conversation_id), role: String(existing.role),
      content: String(existing.content), authorId: String(existing.author_id), createdAt: String(existing.created_at)
    }), replayed: true };
  }
  const id = randomUUID();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO conversation_messages(id, conversation_id, role, content, author_id, idempotency_key, created_at)
    VALUES(?,?,'user',?,?,?,?)
  `).run(id, input.conversationId, input.content, actorId, input.idempotencyKey, now);
  db.prepare("UPDATE conversations SET updated_at=? WHERE id=?").run(now, input.conversationId);
  const row = db.prepare("SELECT * FROM conversation_messages WHERE id=?").get(id) as Row;
  return { message: conversationMessageSchema.parse({
    id: String(row.id), conversationId: String(row.conversation_id), role: String(row.role),
    content: String(row.content), authorId: String(row.author_id), createdAt: String(row.created_at)
  }), replayed: false };
}
