import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import {
  conversationCreateCommandSchema,
  conversationMessageCreateCommandSchema,
  conversationRecordSchema,
  conversationMessageSchema,
  type ConversationRecord,
  type ConversationMessage
} from "@sidon/contracts";

type Row = Record<string, unknown>;

export class ConversationStoreError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "ConversationStoreError";
  }
}

function mapConversation(row: Row): ConversationRecord {
  const preview = row.last_message_preview === null || row.last_message_preview === undefined
    ? undefined
    : String(row.last_message_preview);
  const lastMessageAt = row.last_message_at === null || row.last_message_at === undefined
    ? undefined
    : String(row.last_message_at);
  return conversationRecordSchema.parse({
    id: String(row.id),
    scope: { organizationId: String(row.organization_id), ventureId: String(row.venture_id) },
    target: {
      type: String(row.target_type),
      ...(row.target_id === null || row.target_id === undefined ? {} : { targetId: String(row.target_id) })
    },
    title: String(row.title),
    createdBy: String(row.created_by),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    messageCount: Number(row.message_count ?? 0),
    ...(lastMessageAt ? { lastMessageAt } : {}),
    ...(preview ? { lastMessagePreview: preview } : {})
  });
}

function mapMessage(row: Row): ConversationMessage {
  return conversationMessageSchema.parse({
    id: String(row.id),
    conversationId: String(row.conversation_id),
    role: String(row.role),
    content: String(row.content),
    authorId: String(row.author_id),
    createdAt: String(row.created_at)
  });
}

export function initializeConversationStore(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS conversations (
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
    CREATE INDEX IF NOT EXISTS conversations_scope_updated_idx
      ON conversations(organization_id, venture_id, updated_at DESC);
    CREATE TABLE IF NOT EXISTS conversation_messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL REFERENCES conversations(id),
      role TEXT NOT NULL CHECK(role IN ('user','assistant','agent','system')),
      content TEXT NOT NULL CHECK(length(content) BETWEEN 1 AND 16000),
      author_id TEXT NOT NULL,
      idempotency_key TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(conversation_id, idempotency_key)
    );
    CREATE INDEX IF NOT EXISTS conversation_messages_history_idx
      ON conversation_messages(conversation_id, created_at, id);
    CREATE TRIGGER IF NOT EXISTS conversation_messages_no_update
      BEFORE UPDATE ON conversation_messages BEGIN
        SELECT RAISE(ABORT, 'conversation messages are append-only');
      END;
    CREATE TRIGGER IF NOT EXISTS conversation_messages_no_delete
      BEFORE DELETE ON conversation_messages BEGIN
        SELECT RAISE(ABORT, 'conversation messages are append-only');
      END;
    CREATE TRIGGER IF NOT EXISTS conversations_no_delete
      BEFORE DELETE ON conversations BEGIN
        SELECT RAISE(ABORT, 'conversation history cannot be deleted');
      END;
  `);
}

function findConversationRow(db: Database.Database, conversationId: string): Row | undefined {
  return db.prepare(`
    SELECT c.*,
      (SELECT COUNT(*) FROM conversation_messages m WHERE m.conversation_id=c.id) AS message_count,
      (SELECT m.created_at FROM conversation_messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC, m.id DESC LIMIT 1) AS last_message_at,
      (SELECT substr(m.content, 1, 240) FROM conversation_messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC, m.id DESC LIMIT 1) AS last_message_preview
    FROM conversations c WHERE c.id=? AND c.organization_id IS NOT NULL
  `).get(conversationId) as Row | undefined;
}

export function createConversation(
  db: Database.Database,
  input: unknown,
  actorId: string
): { conversation: ConversationRecord; replayed: boolean } {
  const parsed = conversationCreateCommandSchema.parse(input);
  const existing = db.prepare("SELECT * FROM conversations WHERE organization_id=? AND idempotency_key=?")
    .get(parsed.scope.organizationId, parsed.idempotencyKey) as Row | undefined;
  if (existing) {
    if (
      String(existing.venture_id) !== parsed.scope.ventureId ||
      String(existing.target_type) !== parsed.target.type ||
      (existing.target_id ?? undefined) !== parsed.target.targetId ||
      String(existing.title) !== parsed.title ||
      String(existing.created_by) !== actorId
    ) throw new ConversationStoreError("IDEMPOTENCY_CONFLICT", "This conversation request key was already used with different data.");
    return { conversation: mapConversation(findConversationRow(db, String(existing.id))!), replayed: true };
  }
  const id = randomUUID();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO conversations(id, workspace_id, organization_id, venture_id, target_type, target_id, title, created_by, idempotency_key, created_at, updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?)
  `).run(id, parsed.scope.organizationId, parsed.scope.organizationId, parsed.scope.ventureId, parsed.target.type, parsed.target.targetId ?? null, parsed.title, actorId, parsed.idempotencyKey, now, now);
  return { conversation: mapConversation(findConversationRow(db, id)!), replayed: false };
}

export function listConversations(db: Database.Database, scope: { organizationId: string; ventureId: string }, limit: number): ConversationRecord[] {
  const rows = db.prepare(`
    SELECT c.*,
      (SELECT COUNT(*) FROM conversation_messages m WHERE m.conversation_id=c.id) AS message_count,
      (SELECT m.created_at FROM conversation_messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC, m.id DESC LIMIT 1) AS last_message_at,
      (SELECT substr(m.content, 1, 240) FROM conversation_messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC, m.id DESC LIMIT 1) AS last_message_preview
    FROM conversations c
    WHERE c.organization_id=? AND c.venture_id=?
    ORDER BY c.updated_at DESC, c.id DESC LIMIT ?
  `).all(scope.organizationId, scope.ventureId, limit) as Row[];
  return rows.map(mapConversation);
}

export function getConversation(db: Database.Database, conversationId: string): ConversationRecord | null {
  const row = findConversationRow(db, conversationId);
  return row ? mapConversation(row) : null;
}

export function listConversationMessages(db: Database.Database, conversationId: string, limit: number): ConversationMessage[] {
  const rows = db.prepare(`
    SELECT * FROM (
      SELECT * FROM conversation_messages WHERE conversation_id=?
      ORDER BY created_at DESC, id DESC LIMIT ?
    ) ORDER BY created_at ASC, id ASC
  `).all(conversationId, limit) as Row[];
  return rows.map(mapMessage);
}

export function appendUserConversationMessage(
  db: Database.Database,
  input: unknown,
  actorId: string
): { message: ConversationMessage; replayed: boolean } {
  const parsed = conversationMessageCreateCommandSchema.parse(input);
  const existing = db.prepare("SELECT * FROM conversation_messages WHERE conversation_id=? AND idempotency_key=?")
    .get(parsed.conversationId, parsed.idempotencyKey) as Row | undefined;
  if (existing) {
    if (String(existing.content) !== parsed.content || String(existing.author_id) !== actorId || String(existing.role) !== "user") {
      throw new ConversationStoreError("IDEMPOTENCY_CONFLICT", "This message request key was already used with different data.");
    }
    return { message: mapMessage(existing), replayed: true };
  }
  const id = randomUUID();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO conversation_messages(id, conversation_id, role, content, author_id, idempotency_key, created_at)
    VALUES(?,?,'user',?,?,?,?)
  `).run(id, parsed.conversationId, parsed.content, actorId, parsed.idempotencyKey, now);
  db.prepare("UPDATE conversations SET updated_at=? WHERE id=?").run(now, parsed.conversationId);
  const row = db.prepare("SELECT * FROM conversation_messages WHERE id=?").get(id) as Row;
  return { message: mapMessage(row), replayed: false };
}


export function getConversationMessage(db: Database.Database, messageId: string): ConversationMessage | null {
  const row = db.prepare("SELECT * FROM conversation_messages WHERE id=?").get(messageId) as Row | undefined;
  return row ? mapMessage(row) : null;
}

export function getConversationReply(
  db: Database.Database,
  conversationId: string,
  userMessageId: string
): ConversationMessage | null {
  const row = db.prepare("SELECT * FROM conversation_messages WHERE conversation_id=? AND role='assistant' AND idempotency_key=?")
    .get(conversationId, userMessageId) as Row | undefined;
  return row ? mapMessage(row) : null;
}

export function appendTrustedConversationReply(
  db: Database.Database,
  input: { conversationId: string; userMessageId: string; content: string; modelId: string; providerType?: "ollama" | "nvidia-nim" }
): { message: ConversationMessage; replayed: boolean } {
  const existing = getConversationReply(db, input.conversationId, input.userMessageId);
  if (existing) return { message: existing, replayed: true };
  const id = randomUUID();
  const now = new Date().toISOString();
  const authorId = `model:${input.providerType ?? "ollama"}:${input.modelId}`;
  db.prepare(`
    INSERT INTO conversation_messages(id, conversation_id, role, content, author_id, idempotency_key, created_at)
    VALUES(?,?,'assistant',?,?,?,?)
  `).run(id, input.conversationId, input.content, authorId, input.userMessageId, now);
  db.prepare("UPDATE conversations SET updated_at=? WHERE id=?").run(now, input.conversationId);
  const row = db.prepare("SELECT * FROM conversation_messages WHERE id=?").get(id) as Row;
  return { message: mapMessage(row), replayed: false };
}
