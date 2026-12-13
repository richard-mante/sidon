import { createHash, randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import {
  knowledgeChunkRecordSchema,
  knowledgeSearchResultSchema,
  workspaceKnowledgeDocumentCreateCommandSchema,
  workspaceKnowledgeDocumentsListCommandSchema,
  workspaceKnowledgeDocumentRecordSchema,
  workspaceKnowledgeSearchCommandSchema,
  workspaceKnowledgeSourceRecordSchema,
  workspaceKnowledgeSourcesListCommandSchema,
  type KnowledgeChunkRecord,
  type KnowledgeSearchResult,
  type WorkspaceKnowledgeDocumentRecord,
  type WorkspaceKnowledgeSourceRecord
} from "@sidon/contracts";

type Row = Record<string, unknown>;
const CHUNK_SIZE = 1800;
const CHUNK_OVERLAP = 200;

function digest(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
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
      id: randomUUID(), documentId, ordinal, content: value,
      startOffset: start, endOffset: end, contentDigest: digest(value), createdAt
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

function mapSource(row: Row): WorkspaceKnowledgeSourceRecord {
  return workspaceKnowledgeSourceRecordSchema.parse({
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    title: String(row.title),
    type: String(row.source_type),
    origin: String(row.origin),
    ...(row.owner == null ? {} : { owner: String(row.owner) }),
    license: String(row.license),
    usageConstraints: String(row.usage_constraints),
    ...(row.original_uri == null ? {} : { originalUri: String(row.original_uri) }),
    acquiredAt: String(row.acquired_at),
    createdBy: String(row.created_by),
    createdAt: String(row.created_at),
    documentCount: Number(row.document_count ?? 0)
  });
}

function mapDocument(row: Row): WorkspaceKnowledgeDocumentRecord {
  return workspaceKnowledgeDocumentRecordSchema.parse({
    id: String(row.id),
    sourceId: String(row.source_id),
    workspaceId: String(row.workspace_id),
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

function sourceRow(db: Database.Database, sourceId: string): Row | undefined {
  return db.prepare(`
    SELECT s.*, (SELECT COUNT(*) FROM knowledge_documents d WHERE d.source_id=s.id) AS document_count
    FROM knowledge_sources s WHERE s.id=? AND s.organization_id IS NULL
  `).get(sourceId) as Row | undefined;
}

function documentRows(db: Database.Database, documentId: string): {
  source: WorkspaceKnowledgeSourceRecord;
  document: WorkspaceKnowledgeDocumentRecord;
  chunks: KnowledgeChunkRecord[];
} | null {
  const row = db.prepare("SELECT * FROM knowledge_documents WHERE id=? AND organization_id IS NULL")
    .get(documentId) as Row | undefined;
  if (!row) return null;
  const source = sourceRow(db, String(row.source_id));
  if (!source) return null;
  const chunks = db.prepare("SELECT * FROM knowledge_chunks WHERE document_id=? ORDER BY ordinal")
    .all(documentId) as Row[];
  return { source: mapSource(source), document: mapDocument(row), chunks: chunks.map(mapChunk) };
}

/** Migration 19: move knowledge documents onto workspace ownership without losing venture data or evidence. */
export function migrateKnowledgeToWorkspaceContext(db: Database.Database): void {
  db.exec(`
    CREATE TABLE knowledge_sources_workspace_migrated (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id),
      organization_id TEXT,
      venture_id TEXT,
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
      CHECK((organization_id IS NULL AND venture_id IS NULL) OR (organization_id IS NOT NULL AND venture_id IS NOT NULL)),
      FOREIGN KEY(organization_id, venture_id) REFERENCES ventures(organization_id, id)
    );
    INSERT INTO knowledge_sources_workspace_migrated
      (id,workspace_id,organization_id,venture_id,title,source_type,origin,owner,license,usage_constraints,original_uri,acquired_at,created_by,idempotency_key,created_at)
    SELECT id,organization_id,organization_id,venture_id,title,source_type,origin,owner,license,usage_constraints,original_uri,acquired_at,created_by,idempotency_key,created_at
    FROM knowledge_sources;

    CREATE TABLE knowledge_documents_workspace_migrated (
      id TEXT PRIMARY KEY,
      source_id TEXT NOT NULL UNIQUE REFERENCES knowledge_sources_workspace_migrated(id),
      workspace_id TEXT NOT NULL REFERENCES workspaces(id),
      organization_id TEXT,
      venture_id TEXT,
      title TEXT NOT NULL,
      media_type TEXT NOT NULL CHECK(media_type IN ('text/markdown','text/plain')),
      content TEXT NOT NULL,
      content_digest TEXT NOT NULL CHECK(length(content_digest)=64),
      character_count INTEGER NOT NULL CHECK(character_count BETWEEN 1 AND 8000),
      chunk_count INTEGER NOT NULL CHECK(chunk_count>0),
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      CHECK((organization_id IS NULL AND venture_id IS NULL) OR (organization_id IS NOT NULL AND venture_id IS NOT NULL)),
      FOREIGN KEY(organization_id, venture_id) REFERENCES ventures(organization_id, id)
    );
    INSERT INTO knowledge_documents_workspace_migrated
      (id,source_id,workspace_id,organization_id,venture_id,title,media_type,content,content_digest,character_count,chunk_count,created_by,created_at)
    SELECT id,source_id,organization_id,organization_id,venture_id,title,media_type,content,content_digest,character_count,chunk_count,created_by,created_at
    FROM knowledge_documents;

    CREATE TABLE knowledge_chunks_workspace_migrated (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES knowledge_documents_workspace_migrated(id),
      ordinal INTEGER NOT NULL CHECK(ordinal>=0),
      content TEXT NOT NULL CHECK(length(content) BETWEEN 1 AND 1800),
      start_offset INTEGER NOT NULL CHECK(start_offset>=0),
      end_offset INTEGER NOT NULL CHECK(end_offset>start_offset),
      content_digest TEXT NOT NULL CHECK(length(content_digest)=64),
      created_at TEXT NOT NULL,
      UNIQUE(document_id,ordinal)
    );
    INSERT INTO knowledge_chunks_workspace_migrated
      (id,document_id,ordinal,content,start_offset,end_offset,content_digest,created_at)
    SELECT id,document_id,ordinal,content,start_offset,end_offset,content_digest,created_at
    FROM knowledge_chunks;

    CREATE TABLE knowledge_evidence_workspace_migrated (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL,
      venture_id TEXT NOT NULL,
      claim_id TEXT NOT NULL,
      document_id TEXT NOT NULL,
      chunk_id TEXT NOT NULL,
      start_offset INTEGER NOT NULL CHECK(start_offset>=0),
      end_offset INTEGER NOT NULL CHECK(end_offset>start_offset),
      excerpt TEXT NOT NULL CHECK(length(excerpt) BETWEEN 1 AND 500),
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(organization_id,venture_id,id),
      FOREIGN KEY(organization_id,venture_id,claim_id) REFERENCES knowledge_claims(organization_id,venture_id,id),
      FOREIGN KEY(document_id) REFERENCES knowledge_documents_workspace_migrated(id),
      FOREIGN KEY(chunk_id) REFERENCES knowledge_chunks_workspace_migrated(id),
      FOREIGN KEY(organization_id,venture_id) REFERENCES ventures(organization_id,id)
    );
    INSERT INTO knowledge_evidence_workspace_migrated
      (id,organization_id,venture_id,claim_id,document_id,chunk_id,start_offset,end_offset,excerpt,created_by,created_at)
    SELECT id,organization_id,venture_id,claim_id,document_id,chunk_id,start_offset,end_offset,excerpt,created_by,created_at
    FROM knowledge_evidence;

    DROP TABLE knowledge_evidence;
    DROP TABLE knowledge_chunks;
    DROP TABLE knowledge_documents;
    DROP TABLE knowledge_sources;
    ALTER TABLE knowledge_sources_workspace_migrated RENAME TO knowledge_sources;
    ALTER TABLE knowledge_documents_workspace_migrated RENAME TO knowledge_documents;
    ALTER TABLE knowledge_chunks_workspace_migrated RENAME TO knowledge_chunks;
    ALTER TABLE knowledge_evidence_workspace_migrated RENAME TO knowledge_evidence;

    CREATE UNIQUE INDEX knowledge_sources_legacy_idempotency_idx
      ON knowledge_sources(organization_id,venture_id,idempotency_key) WHERE organization_id IS NOT NULL;
    CREATE UNIQUE INDEX knowledge_sources_workspace_idempotency_idx
      ON knowledge_sources(workspace_id,idempotency_key) WHERE organization_id IS NULL;
    CREATE UNIQUE INDEX knowledge_sources_scope_id_idx
      ON knowledge_sources(organization_id,venture_id,id) WHERE organization_id IS NOT NULL;
    CREATE INDEX knowledge_sources_scope_created_idx
      ON knowledge_sources(organization_id,venture_id,created_at DESC);
    CREATE INDEX knowledge_sources_workspace_created_idx
      ON knowledge_sources(workspace_id,created_at DESC);
    CREATE INDEX knowledge_documents_scope_created_idx
      ON knowledge_documents(organization_id,venture_id,created_at DESC);
    CREATE INDEX knowledge_documents_workspace_created_idx
      ON knowledge_documents(workspace_id,created_at DESC);
    CREATE INDEX knowledge_chunks_document_order_idx
      ON knowledge_chunks(document_id,ordinal);
    CREATE INDEX knowledge_evidence_claim_idx
      ON knowledge_evidence(organization_id,venture_id,claim_id);

    CREATE TRIGGER knowledge_documents_scope_insert
      BEFORE INSERT ON knowledge_documents
      WHEN NOT EXISTS (
        SELECT 1 FROM knowledge_sources s
        WHERE s.id=NEW.source_id AND s.workspace_id=NEW.workspace_id
          AND s.organization_id IS NEW.organization_id AND s.venture_id IS NEW.venture_id
      ) BEGIN
        SELECT RAISE(ABORT,'knowledge document scope must match its source');
      END;
    CREATE TRIGGER knowledge_sources_no_update
      BEFORE UPDATE ON knowledge_sources BEGIN SELECT RAISE(ABORT,'knowledge source records are immutable'); END;
    CREATE TRIGGER knowledge_sources_no_delete
      BEFORE DELETE ON knowledge_sources BEGIN SELECT RAISE(ABORT,'knowledge source records are retained'); END;
    CREATE TRIGGER knowledge_documents_no_update
      BEFORE UPDATE ON knowledge_documents BEGIN SELECT RAISE(ABORT,'knowledge document versions are immutable'); END;
    CREATE TRIGGER knowledge_documents_no_delete
      BEFORE DELETE ON knowledge_documents BEGIN SELECT RAISE(ABORT,'knowledge document versions are retained'); END;
    CREATE TRIGGER knowledge_chunks_no_update
      BEFORE UPDATE ON knowledge_chunks BEGIN SELECT RAISE(ABORT,'knowledge chunks are immutable'); END;
    CREATE TRIGGER knowledge_chunks_no_delete
      BEFORE DELETE ON knowledge_chunks BEGIN SELECT RAISE(ABORT,'knowledge chunks are retained'); END;
    CREATE TRIGGER knowledge_evidence_scope_insert
      BEFORE INSERT ON knowledge_evidence
      WHEN NOT EXISTS (
        SELECT 1 FROM knowledge_chunks c JOIN knowledge_documents d ON d.id=c.document_id
        WHERE c.id=NEW.chunk_id AND c.document_id=NEW.document_id
          AND d.organization_id=NEW.organization_id AND d.venture_id=NEW.venture_id
      ) BEGIN
        SELECT RAISE(ABORT,'knowledge evidence must reference a chunk in the same scoped document');
      END;
  `);
  const violations = db.pragma("foreign_key_check") as unknown[];
  if (violations.length > 0) throw new Error("Knowledge workspace migration produced an invalid source, document, chunk or evidence reference.");
}

export function createWorkspaceKnowledgeDocument(
  db: Database.Database,
  input: unknown,
  actorId: string
): { source: WorkspaceKnowledgeSourceRecord; document: WorkspaceKnowledgeDocumentRecord; chunks: KnowledgeChunkRecord[]; replayed: boolean } {
  const parsed = workspaceKnowledgeDocumentCreateCommandSchema.parse(input);
  return db.transaction(() => {
    const existing = db.prepare(`
      SELECT s.id AS source_id,d.id AS document_id,s.title AS source_title,s.source_type,s.origin,s.owner,
        s.license,s.usage_constraints,s.original_uri,s.acquired_at,d.title AS document_title,d.media_type,
        d.content_digest,s.created_by
      FROM knowledge_sources s JOIN knowledge_documents d ON d.source_id=s.id
      WHERE s.workspace_id=? AND s.organization_id IS NULL AND s.idempotency_key=?
    `).get(parsed.workspaceId, parsed.idempotencyKey) as Row | undefined;
    const contentDigest = digest(parsed.content);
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
      if (!same) throw new Error("IDEMPOTENCY_CONFLICT");
      const detail = documentRows(db, String(existing.document_id));
      if (!detail) throw new Error("KNOWLEDGE_DOCUMENT_NOT_FOUND");
      return { ...detail, replayed: true };
    }

    const now = new Date().toISOString();
    const sourceId = randomUUID();
    const documentId = randomUUID();
    const chunks = splitIntoChunks(parsed.content, documentId, now);
    db.prepare(`
      INSERT INTO knowledge_sources
        (id,workspace_id,organization_id,venture_id,title,source_type,origin,owner,license,usage_constraints,original_uri,acquired_at,created_by,idempotency_key,created_at)
      VALUES(?,?,NULL,NULL,?,?,?,?,?,?,?,?,?,?,?)
    `).run(sourceId,parsed.workspaceId,parsed.source.title,parsed.source.type,parsed.source.origin,
      parsed.source.owner ?? null,parsed.source.license,parsed.source.usageConstraints,parsed.source.originalUri ?? null,
      parsed.source.acquiredAt,actorId,parsed.idempotencyKey,now);
    db.prepare(`
      INSERT INTO knowledge_documents
        (id,source_id,workspace_id,organization_id,venture_id,title,media_type,content,content_digest,character_count,chunk_count,created_by,created_at)
      VALUES(?,?,?,NULL,NULL,?,?,?,?,?,?,?,?)
    `).run(documentId,sourceId,parsed.workspaceId,parsed.document.title,parsed.document.mediaType,parsed.content,
      contentDigest,parsed.content.length,chunks.length,actorId,now);
    const insertChunk = db.prepare(`
      INSERT INTO knowledge_chunks(id,document_id,ordinal,content,start_offset,end_offset,content_digest,created_at)
      VALUES(?,?,?,?,?,?,?,?)
    `);
    for (const chunk of chunks) insertChunk.run(chunk.id,chunk.documentId,chunk.ordinal,chunk.content,chunk.startOffset,chunk.endOffset,chunk.contentDigest,chunk.createdAt);
    const detail = documentRows(db,documentId);
    if (!detail) throw new Error("KNOWLEDGE_DOCUMENT_NOT_FOUND");
    return { ...detail, replayed: false };
  })();
}

export function listWorkspaceKnowledgeSources(db: Database.Database, input: unknown): WorkspaceKnowledgeSourceRecord[] {
  const parsed = workspaceKnowledgeSourcesListCommandSchema.parse(input);
  const rows = db.prepare(`
    SELECT s.*,(SELECT COUNT(*) FROM knowledge_documents d WHERE d.source_id=s.id) AS document_count
    FROM knowledge_sources s
    WHERE s.workspace_id=? AND s.organization_id IS NULL
    ORDER BY s.created_at DESC,s.id DESC LIMIT ?
  `).all(parsed.workspaceId,parsed.limit) as Row[];
  return rows.map(mapSource);
}

function toMatchExpression(query: string): string {
  const tokens = [...new Set(query.match(/[\p{L}\p{N}]+/gu) ?? [])].slice(0,12);
  return tokens.length ? tokens.map(token => '"' + token.replaceAll('"','""') + '"').join(" AND ") : "";
}

export function searchWorkspaceKnowledge(db: Database.Database, input: unknown): KnowledgeSearchResult[] {
  const parsed = workspaceKnowledgeSearchCommandSchema.parse(input);
  const match = toMatchExpression(parsed.query);
  if (!match) return [];
  const rows = db.prepare(`
    SELECT s.id AS source_id,d.id AS document_id,c.id AS chunk_id,
      s.title AS source_title,d.title AS document_title,s.source_type,d.media_type,
      c.ordinal AS chunk_ordinal,
      snippet(knowledge_chunks_fts,0,'‹','›',' … ',20) AS snippet,
      c.start_offset,c.end_offset,bm25(knowledge_chunks_fts) AS relevance,c.created_at
    FROM knowledge_chunks_fts
    JOIN knowledge_chunks c ON c.rowid=knowledge_chunks_fts.rowid
    JOIN knowledge_documents d ON d.id=c.document_id
    JOIN knowledge_sources s ON s.id=d.source_id
    WHERE knowledge_chunks_fts MATCH ? AND d.workspace_id=? AND d.organization_id IS NULL
    ORDER BY relevance ASC,c.document_id ASC,c.ordinal ASC LIMIT ?
  `).all(match,parsed.workspaceId,parsed.limit) as Row[];
  return rows.map(row => knowledgeSearchResultSchema.parse({
    sourceId:String(row.source_id),documentId:String(row.document_id),chunkId:String(row.chunk_id),
    sourceTitle:String(row.source_title),documentTitle:String(row.document_title),sourceType:String(row.source_type),
    mediaType:String(row.media_type),chunkOrdinal:Number(row.chunk_ordinal),snippet:String(row.snippet),
    startOffset:Number(row.start_offset),endOffset:Number(row.end_offset),relevance:Number(row.relevance),createdAt:String(row.created_at)
  }));
}


export function listWorkspaceKnowledgeDocumentIds(db: Database.Database, input: unknown): string[] {
  const parsed = workspaceKnowledgeDocumentsListCommandSchema.parse(input);
  const rows = db.prepare(`
    SELECT d.id
    FROM knowledge_documents d
    WHERE d.workspace_id=? AND d.organization_id IS NULL
    ORDER BY d.created_at DESC,d.id DESC LIMIT ? OFFSET ?
  `).all(parsed.workspaceId, parsed.limit, parsed.offset) as Row[];
  return rows.map(row => String(row.id));
}

export function getWorkspaceKnowledgeDocumentContent(
  db: Database.Database,
  workspaceId: string,
  documentId: string
): { source: WorkspaceKnowledgeSourceRecord; document: WorkspaceKnowledgeDocumentRecord; content: string } | null {
  const detail = documentRows(db, documentId);
  if (!detail || detail.document.workspaceId !== workspaceId) return null;
  const row = db.prepare(`
    SELECT content FROM knowledge_documents
    WHERE id=? AND workspace_id=? AND organization_id IS NULL
  `).get(documentId, workspaceId) as Row | undefined;
  if (!row) return null;
  return { source: detail.source, document: detail.document, content: String(row.content) };
}
