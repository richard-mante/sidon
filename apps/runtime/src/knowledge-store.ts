import { createHash, randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import {
  knowledgeChunkRecordSchema,
  knowledgeDocumentCreateCommandSchema,
  knowledgeDocumentDetailSchema,
  knowledgeDocumentRecordSchema,
  knowledgeDocumentsListCommandSchema,
  knowledgeDocumentSummarySchema,
  knowledgeSourceRecordSchema,
  type KnowledgeChunkRecord,
  type KnowledgeDocumentCreateCommand,
  type KnowledgeDocumentRecord,
  type KnowledgeDocumentSummaryRecord,
  type KnowledgeSourceRecord
} from "@sidon/contracts";

type Row = Record<string, unknown>;

const CHUNK_SIZE = 1800;
const CHUNK_OVERLAP = 200;

export class KnowledgeStoreError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "KnowledgeStoreError";
  }
}

function digest(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function mapSource(row: Row): KnowledgeSourceRecord {
  return knowledgeSourceRecordSchema.parse({
    id: String(row.id),
    scope: {
      organizationId: String(row.organization_id),
      ventureId: String(row.venture_id)
    },
    title: String(row.title),
    type: String(row.source_type),
    origin: String(row.origin),
    ...(row.owner === null || row.owner === undefined ? {} : { owner: String(row.owner) }),
    license: String(row.license),
    usageConstraints: String(row.usage_constraints),
    ...(row.original_uri === null || row.original_uri === undefined ? {} : { originalUri: String(row.original_uri) }),
    acquiredAt: String(row.acquired_at),
    createdBy: String(row.created_by),
    createdAt: String(row.created_at),
    documentCount: Number(row.document_count ?? 0)
  });
}

function mapDocument(row: Row): KnowledgeDocumentRecord {
  return knowledgeDocumentRecordSchema.parse({
    id: String(row.id),
    sourceId: String(row.source_id),
    scope: {
      organizationId: String(row.organization_id),
      ventureId: String(row.venture_id)
    },
    title: String(row.title),
    mediaType: String(row.media_type),
    contentDigest: String(row.content_digest),
    characterCount: Number(row.character_count),
    chunkCount: Number(row.chunk_count),
    createdBy: String(row.created_by),
    createdAt: String(row.created_at)
  });
}

function mapChunk(row: Row): KnowledgeChunkRecord {
  return knowledgeChunkRecordSchema.parse({
    id: String(row.id),
    documentId: String(row.document_id),
    ordinal: Number(row.ordinal),
    content: String(row.content),
    startOffset: Number(row.start_offset),
    endOffset: Number(row.end_offset),
    contentDigest: String(row.content_digest),
    createdAt: String(row.created_at)
  });
}

function splitIntoChunks(content: string, documentId: string, createdAt: string): KnowledgeChunkRecord[] {
  const chunks: KnowledgeChunkRecord[] = [];
  let start = 0;
  let ordinal = 0;

  while (start < content.length) {
    let end = Math.min(content.length, start + CHUNK_SIZE);
    if (end < content.length && end > 0) {
      const code = content.charCodeAt(end);
      if (code >= 0xdc00 && code <= 0xdfff) end += 1;
    }
    const value = content.slice(start, end);
    chunks.push(knowledgeChunkRecordSchema.parse({
      id: randomUUID(),
      documentId,
      ordinal,
      content: value,
      startOffset: start,
      endOffset: end,
      contentDigest: digest(value),
      createdAt
    }));
    if (end >= content.length) break;
    let nextStart = Math.max(start + 1, end - CHUNK_OVERLAP);
    const code = content.charCodeAt(nextStart);
    if (code >= 0xdc00 && code <= 0xdfff) nextStart -= 1;
    start = nextStart;
    ordinal += 1;
  }

  return chunks;
}

export function initializeKnowledgeStore(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS knowledge_sources (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL,
      venture_id TEXT NOT NULL,
      title TEXT NOT NULL,
      source_type TEXT NOT NULL CHECK(source_type IN ('book','paper','article','documentation','repository','course','video','meeting_note','internal_artifact','other')),
      origin TEXT NOT NULL CHECK(origin IN ('external','internal')),
      owner TEXT,
      license TEXT NOT NULL,
      usage_constraints TEXT NOT NULL,
      original_uri TEXT,
      acquired_at TEXT NOT NULL,
      created_by TEXT NOT NULL,
      idempotency_key TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(organization_id, venture_id, idempotency_key),
      UNIQUE(organization_id, venture_id, id),
      FOREIGN KEY(organization_id, venture_id) REFERENCES ventures(organization_id, id)
    );

    CREATE INDEX IF NOT EXISTS knowledge_sources_scope_created_idx
      ON knowledge_sources(organization_id, venture_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS knowledge_documents (
      id TEXT PRIMARY KEY,
      source_id TEXT NOT NULL UNIQUE,
      organization_id TEXT NOT NULL,
      venture_id TEXT NOT NULL,
      title TEXT NOT NULL,
      media_type TEXT NOT NULL CHECK(media_type IN ('text/markdown','text/plain')),
      content TEXT NOT NULL,
      content_digest TEXT NOT NULL CHECK(length(content_digest) = 64),
      character_count INTEGER NOT NULL CHECK(character_count BETWEEN 1 AND 8000),
      chunk_count INTEGER NOT NULL CHECK(chunk_count > 0),
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY(source_id) REFERENCES knowledge_sources(id),
      FOREIGN KEY(organization_id, venture_id) REFERENCES ventures(organization_id, id)
    );

    CREATE INDEX IF NOT EXISTS knowledge_documents_scope_created_idx
      ON knowledge_documents(organization_id, venture_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS knowledge_chunks (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES knowledge_documents(id),
      ordinal INTEGER NOT NULL CHECK(ordinal >= 0),
      content TEXT NOT NULL CHECK(length(content) BETWEEN 1 AND 1800),
      start_offset INTEGER NOT NULL CHECK(start_offset >= 0),
      end_offset INTEGER NOT NULL CHECK(end_offset > start_offset),
      content_digest TEXT NOT NULL CHECK(length(content_digest) = 64),
      created_at TEXT NOT NULL,
      UNIQUE(document_id, ordinal)
    );

    CREATE INDEX IF NOT EXISTS knowledge_chunks_document_order_idx
      ON knowledge_chunks(document_id, ordinal);

    CREATE TRIGGER IF NOT EXISTS knowledge_documents_scope_insert
      BEFORE INSERT ON knowledge_documents
      WHEN NOT EXISTS (
        SELECT 1 FROM knowledge_sources s
        WHERE s.id = NEW.source_id
          AND s.organization_id = NEW.organization_id
          AND s.venture_id = NEW.venture_id
      ) BEGIN
        SELECT RAISE(ABORT, 'knowledge document scope must match its source');
      END;

    CREATE TRIGGER IF NOT EXISTS knowledge_sources_no_update
      BEFORE UPDATE ON knowledge_sources BEGIN
        SELECT RAISE(ABORT, 'knowledge source records are immutable');
      END;
    CREATE TRIGGER IF NOT EXISTS knowledge_sources_no_delete
      BEFORE DELETE ON knowledge_sources BEGIN
        SELECT RAISE(ABORT, 'knowledge source records are retained');
      END;
    CREATE TRIGGER IF NOT EXISTS knowledge_documents_no_update
      BEFORE UPDATE ON knowledge_documents BEGIN
        SELECT RAISE(ABORT, 'knowledge document versions are immutable');
      END;
    CREATE TRIGGER IF NOT EXISTS knowledge_documents_no_delete
      BEFORE DELETE ON knowledge_documents BEGIN
        SELECT RAISE(ABORT, 'knowledge document versions are retained');
      END;
    CREATE TRIGGER IF NOT EXISTS knowledge_chunks_no_update
      BEFORE UPDATE ON knowledge_chunks BEGIN
        SELECT RAISE(ABORT, 'knowledge chunks are immutable');
      END;
    CREATE TRIGGER IF NOT EXISTS knowledge_chunks_no_delete
      BEFORE DELETE ON knowledge_chunks BEGIN
        SELECT RAISE(ABORT, 'knowledge chunks are retained');
      END;
  `);
}

function findSourceRow(db: Database.Database, sourceId: string): Row | undefined {
  return db.prepare(`
    SELECT s.*, (SELECT COUNT(*) FROM knowledge_documents d WHERE d.source_id=s.id) AS document_count
    FROM knowledge_sources s WHERE s.id=?
  `).get(sourceId) as Row | undefined;
}

function findDocumentRow(db: Database.Database, documentId: string): Row | undefined {
  return db.prepare("SELECT * FROM knowledge_documents WHERE id=?").get(documentId) as Row | undefined;
}

function getDocumentDetail(db: Database.Database, documentId: string) {
  const documentRow = findDocumentRow(db, documentId);
  if (!documentRow) return null;
  const sourceRow = findSourceRow(db, String(documentRow.source_id));
  if (!sourceRow) throw new KnowledgeStoreError("KNOWLEDGE_SOURCE_MISSING", "The document source record is missing.");
  const chunkRows = db.prepare("SELECT * FROM knowledge_chunks WHERE document_id=? ORDER BY ordinal ASC")
    .all(documentId) as Row[];
  return knowledgeDocumentDetailSchema.parse({
    source: mapSource(sourceRow),
    document: mapDocument(documentRow),
    chunks: chunkRows.map(mapChunk)
  });
}

function createKnowledgeDocumentInTransaction(
  db: Database.Database,
  input: unknown,
  actorId: string
): { source: KnowledgeSourceRecord; document: KnowledgeDocumentRecord; chunks: KnowledgeChunkRecord[]; replayed: boolean } {
  const parsed = knowledgeDocumentCreateCommandSchema.parse(input) as KnowledgeDocumentCreateCommand;
  const contentDigest = digest(parsed.content);
  const existing = db.prepare(`
    SELECT s.id AS source_id, d.id AS document_id, s.title AS source_title,
      s.source_type, s.origin, s.owner, s.license, s.usage_constraints, s.original_uri,
      s.acquired_at, d.title AS document_title, d.media_type, d.content_digest,
      s.created_by
    FROM knowledge_sources s
    JOIN knowledge_documents d ON d.source_id=s.id
    WHERE s.organization_id=? AND s.venture_id=? AND s.idempotency_key=?
  `).get(parsed.scope.organizationId, parsed.scope.ventureId, parsed.idempotencyKey) as Row | undefined;

  if (existing) {
    const same = String(existing.source_title) === parsed.source.title
      && String(existing.source_type) === parsed.source.type
      && String(existing.origin) === parsed.source.origin
      && (existing.owner ?? undefined) === parsed.source.owner
      && String(existing.license) === parsed.source.license
      && String(existing.usage_constraints) === parsed.source.usageConstraints
      && (existing.original_uri ?? undefined) === parsed.source.originalUri
      && String(existing.acquired_at) === parsed.source.acquiredAt
      && String(existing.document_title) === parsed.document.title
      && String(existing.media_type) === parsed.document.mediaType
      && String(existing.content_digest) === contentDigest
      && String(existing.created_by) === actorId;
    if (!same) throw new KnowledgeStoreError("IDEMPOTENCY_CONFLICT", "This knowledge ingestion key was already used with different source or document data.");
    const detail = getDocumentDetail(db, String(existing.document_id));
    if (!detail) throw new KnowledgeStoreError("KNOWLEDGE_DOCUMENT_NOT_FOUND", "The knowledge document does not exist.");
    return { ...detail, replayed: true };
  }

  const now = new Date().toISOString();
  const sourceId = randomUUID();
  const documentId = randomUUID();
  const chunks = splitIntoChunks(parsed.content, documentId, now);

  const insertSource = db.prepare(`
    INSERT INTO knowledge_sources(
      id, workspace_id, organization_id, venture_id, title, source_type, origin, owner, license,
      usage_constraints, original_uri, acquired_at, created_by, idempotency_key, created_at
    ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `);
  insertSource.run(
    sourceId, parsed.scope.organizationId, parsed.scope.organizationId, parsed.scope.ventureId, parsed.source.title,
    parsed.source.type, parsed.source.origin, parsed.source.owner ?? null, parsed.source.license,
    parsed.source.usageConstraints, parsed.source.originalUri ?? null, parsed.source.acquiredAt,
    actorId, parsed.idempotencyKey, now
  );

  db.prepare(`
    INSERT INTO knowledge_documents(
      id, source_id, workspace_id, organization_id, venture_id, title, media_type, content,
      content_digest, character_count, chunk_count, created_by, created_at
    ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)
  `).run(
    documentId, sourceId, parsed.scope.organizationId, parsed.scope.organizationId, parsed.scope.ventureId,
    parsed.document.title, parsed.document.mediaType, parsed.content, contentDigest,
    parsed.content.length, chunks.length, actorId, now
  );

  const insertChunk = db.prepare(`
    INSERT INTO knowledge_chunks(id, document_id, ordinal, content, start_offset, end_offset, content_digest, created_at)
    VALUES(?,?,?,?,?,?,?,?)
  `);
  for (const chunk of chunks) {
    insertChunk.run(
      chunk.id, chunk.documentId, chunk.ordinal, chunk.content, chunk.startOffset,
      chunk.endOffset, chunk.contentDigest, chunk.createdAt
    );
  }

  const detail = getDocumentDetail(db, documentId);
  if (!detail) throw new KnowledgeStoreError("KNOWLEDGE_DOCUMENT_NOT_FOUND", "The knowledge document could not be retrieved after ingestion.");
  return { ...detail, replayed: false };
}

export function listKnowledgeSources(
  db: Database.Database,
  scope: { organizationId: string; ventureId: string },
  limit: number
): KnowledgeSourceRecord[] {
  const rows = db.prepare(`
    SELECT s.*, (SELECT COUNT(*) FROM knowledge_documents d WHERE d.source_id=s.id) AS document_count
    FROM knowledge_sources s
    WHERE s.organization_id=? AND s.venture_id=?
    ORDER BY s.created_at DESC, s.id DESC LIMIT ?
  `).all(scope.organizationId, scope.ventureId, limit) as Row[];
  return rows.map(mapSource);
}


export function listKnowledgeDocuments(db: Database.Database, input: unknown): KnowledgeDocumentSummaryRecord[] {
  const parsed = knowledgeDocumentsListCommandSchema.parse(input);
  const rows = db.prepare(`
    SELECT d.id, d.source_id, d.organization_id, d.venture_id, d.title, d.media_type, d.character_count, d.chunk_count, d.created_at,
      s.title AS source_title, s.source_type, s.origin AS source_origin, s.owner AS source_owner,
      s.license AS source_license, s.usage_constraints AS source_usage_constraints, s.original_uri AS source_original_uri
    FROM knowledge_documents d
    JOIN knowledge_sources s ON s.id=d.source_id
    WHERE d.organization_id=? AND d.venture_id=?
    ORDER BY d.created_at DESC, d.id DESC LIMIT ?
  `).all(parsed.scope.organizationId, parsed.scope.ventureId, parsed.limit) as Row[];
  return rows.map(row => knowledgeDocumentSummarySchema.parse({
    id: String(row.id),
    sourceId: String(row.source_id),
    scope: { organizationId: String(row.organization_id), ventureId: String(row.venture_id) },
    title: String(row.title),
    mediaType: String(row.media_type),
    characterCount: Number(row.character_count),
    chunkCount: Number(row.chunk_count),
    createdAt: String(row.created_at),
    sourceTitle: String(row.source_title),
    sourceType: String(row.source_type),
    sourceOrigin: String(row.source_origin),
    ...(row.source_owner == null ? {} : { sourceOwner: String(row.source_owner) }),
    sourceLicense: String(row.source_license),
    sourceUsageConstraints: String(row.source_usage_constraints),
    ...(row.source_original_uri == null ? {} : { sourceOriginalUri: String(row.source_original_uri) })
  }));
}

export function getKnowledgeDocument(db: Database.Database, documentId: string) {
  return getDocumentDetail(db, documentId);
}


export function createKnowledgeDocument(
  db: Database.Database,
  input: unknown,
  actorId: string
): { source: KnowledgeSourceRecord; document: KnowledgeDocumentRecord; chunks: KnowledgeChunkRecord[]; replayed: boolean } {
  return db.transaction(() => createKnowledgeDocumentInTransaction(db, input, actorId))();
}
