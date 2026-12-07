import { createHash, randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import {
  knowledgeSourceCreateCommandSchema,
  knowledgeSourceRecordSchema,
  type KnowledgeReviewStatus,
  type KnowledgeSourceRecord,
  type KnowledgeSourceType,
  type KnowledgeSearchResult
} from "@sidon/contracts";

type Row = Record<string, unknown>;

export class KnowledgeStoreError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "KnowledgeStoreError";
  }
}

export type KnowledgeChunk = {
  id: string;
  ordinal: number;
  content: string;
  startOffset: number;
  endOffset: number;
};

function mapSource(db: Database.Database, row: Row): KnowledgeSourceRecord {
  const id = String(row.id);
  const chunkCount = Number(db.prepare("SELECT COUNT(*) AS count FROM knowledge_chunks WHERE source_id=?").get(id)?.count ?? 0);
  const embeddingRows = db.prepare("SELECT DISTINCT provider_type, model_id FROM knowledge_embeddings WHERE source_id=? ORDER BY provider_type, model_id").all(id) as Row[];
  return knowledgeSourceRecordSchema.parse({
    id,
    scope: { organizationId: String(row.organization_id), ventureId: String(row.venture_id) },
    sourceType: String(row.source_type),
    title: String(row.title),
    ...(row.uri ? { uri: String(row.uri) } : {}),
    license: String(row.license),
    reviewStatus: String(row.review_status),
    sourceHash: String(row.source_hash),
    createdBy: String(row.created_by),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    chunkCount,
    embeddingModels: embeddingRows.map(item => `${String(item.provider_type)}:${String(item.model_id).replace(/^ollama\//, "")}`)
  });
}

function appendEvent(
  db: Database.Database,
  input: { sourceId: string; organizationId: string; ventureId: string; eventType: string; actorId: string; details?: Record<string, unknown> }
): void {
  db.prepare(`
    INSERT INTO knowledge_events(id, source_id, organization_id, venture_id, event_type, actor_id, details_json, created_at)
    VALUES(?,?,?,?,?,?,?,?)
  `).run(
    randomUUID(),
    input.sourceId,
    input.organizationId,
    input.ventureId,
    input.eventType,
    input.actorId,
    JSON.stringify(input.details ?? {}),
    new Date().toISOString()
  );
}

export function initializeKnowledgeStore(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS knowledge_sources (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL,
      venture_id TEXT NOT NULL,
      source_type TEXT NOT NULL CHECK(source_type IN ('note','document','book','paper','documentation','website','repository','course','video','conversation','artifact','other')),
      title TEXT NOT NULL,
      uri TEXT,
      license TEXT NOT NULL,
      review_status TEXT NOT NULL CHECK(review_status IN ('pending_review','approved','rejected','archived')),
      source_hash TEXT NOT NULL,
      idempotency_key TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(organization_id, idempotency_key),
      FOREIGN KEY(organization_id, venture_id) REFERENCES ventures(organization_id, id)
    );
    CREATE INDEX IF NOT EXISTS knowledge_sources_scope_status_idx
      ON knowledge_sources(organization_id, venture_id, review_status, updated_at DESC);

    CREATE TABLE IF NOT EXISTS knowledge_documents (
      source_id TEXT PRIMARY KEY REFERENCES knowledge_sources(id),
      format TEXT NOT NULL CHECK(format IN ('markdown','text')),
      content TEXT NOT NULL,
      content_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS knowledge_chunks (
      id TEXT PRIMARY KEY,
      source_id TEXT NOT NULL REFERENCES knowledge_sources(id),
      organization_id TEXT NOT NULL,
      venture_id TEXT NOT NULL,
      ordinal INTEGER NOT NULL CHECK(ordinal >= 0),
      content TEXT NOT NULL CHECK(length(content) BETWEEN 1 AND 4000),
      start_offset INTEGER NOT NULL CHECK(start_offset >= 0),
      end_offset INTEGER NOT NULL CHECK(end_offset > start_offset),
      created_at TEXT NOT NULL,
      UNIQUE(source_id, ordinal)
    );
    CREATE INDEX IF NOT EXISTS knowledge_chunks_scope_source_idx
      ON knowledge_chunks(organization_id, venture_id, source_id, ordinal);

    CREATE TABLE IF NOT EXISTS knowledge_embeddings (
      id TEXT PRIMARY KEY,
      source_id TEXT NOT NULL REFERENCES knowledge_sources(id),
      chunk_id TEXT NOT NULL REFERENCES knowledge_chunks(id),
      organization_id TEXT NOT NULL,
      venture_id TEXT NOT NULL,
      provider_type TEXT NOT NULL CHECK(provider_type IN ('ollama','nvidia-nim')),
      model_id TEXT NOT NULL,
      dimensions INTEGER NOT NULL CHECK(dimensions > 0 AND dimensions <= 32768),
      vector_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(chunk_id, provider_type, model_id)
    );
    CREATE INDEX IF NOT EXISTS knowledge_embeddings_scope_model_idx
      ON knowledge_embeddings(organization_id, venture_id, provider_type, model_id, source_id);

    CREATE TABLE IF NOT EXISTS knowledge_events (
      id TEXT PRIMARY KEY,
      source_id TEXT NOT NULL REFERENCES knowledge_sources(id),
      organization_id TEXT NOT NULL,
      venture_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      details_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS knowledge_events_source_time_idx
      ON knowledge_events(source_id, created_at, id);
    CREATE TRIGGER IF NOT EXISTS knowledge_events_no_update
      BEFORE UPDATE ON knowledge_events BEGIN
        SELECT RAISE(ABORT, 'knowledge events are append-only');
      END;
    CREATE TRIGGER IF NOT EXISTS knowledge_events_no_delete
      BEFORE DELETE ON knowledge_events BEGIN
        SELECT RAISE(ABORT, 'knowledge events are append-only');
      END;
    CREATE TRIGGER IF NOT EXISTS knowledge_documents_no_update
      BEFORE UPDATE ON knowledge_documents BEGIN
        SELECT RAISE(ABORT, 'knowledge source documents are immutable');
      END;
    CREATE TRIGGER IF NOT EXISTS knowledge_documents_no_delete
      BEFORE DELETE ON knowledge_documents BEGIN
        SELECT RAISE(ABORT, 'knowledge source documents are immutable');
      END;

    CREATE VIRTUAL TABLE IF NOT EXISTS knowledge_chunks_fts USING fts5(
      chunk_id UNINDEXED,
      organization_id UNINDEXED,
      venture_id UNINDEXED,
      source_id UNINDEXED,
      title,
      content,
      tokenize='unicode61'
    );
    CREATE TRIGGER IF NOT EXISTS knowledge_chunks_fts_insert
      AFTER INSERT ON knowledge_chunks BEGIN
        INSERT INTO knowledge_chunks_fts(chunk_id, organization_id, venture_id, source_id, title, content)
        SELECT new.id, new.organization_id, new.venture_id, new.source_id, s.title, new.content
        FROM knowledge_sources s WHERE s.id = new.source_id;
      END;
  `);
}

function chunkDocument(content: string): Array<{ ordinal: number; content: string; startOffset: number; endOffset: number }> {
  const maxChars = 1800;
  const overlapChars = 220;
  const chunks: Array<{ ordinal: number; content: string; startOffset: number; endOffset: number }> = [];
  let start = 0;
  while (start < content.length) {
    let end = Math.min(start + maxChars, content.length);
    if (end < content.length) {
      const paragraphBoundary = content.lastIndexOf("\n\n", end);
      const wordBoundary = content.lastIndexOf(" ", end);
      const boundary = Math.max(paragraphBoundary, wordBoundary);
      if (boundary > start + Math.floor(maxChars * 0.65)) end = boundary;
    }
    if (end <= start) end = Math.min(start + maxChars, content.length);
    const raw = content.slice(start, end);
    const leading = raw.search(/\S/);
    const trailing = raw.length - raw.trimEnd().length;
    if (leading >= 0) {
      const chunkStart = start + leading;
      const chunkEnd = end - trailing;
      const text = content.slice(chunkStart, chunkEnd);
      if (text) chunks.push({ ordinal: chunks.length, content: text, startOffset: chunkStart, endOffset: chunkEnd });
    }
    if (end >= content.length) break;
    start = Math.max(start + 1, end - overlapChars);
  }
  return chunks;
}

export function createKnowledgeSource(
  db: Database.Database,
  input: unknown,
  actorId: string
): { source: KnowledgeSourceRecord; replayed: boolean } {
  const parsed = knowledgeSourceCreateCommandSchema.parse(input);
  const sourceHash = createHash("sha256").update(parsed.content, "utf8").digest("hex");
  const existingByKey = db.prepare("SELECT * FROM knowledge_sources WHERE organization_id=? AND idempotency_key=?")
    .get(parsed.scope.organizationId, parsed.idempotencyKey) as Row | undefined;
  if (existingByKey) {
    if (
      String(existingByKey.venture_id) !== parsed.scope.ventureId ||
      String(existingByKey.source_hash) !== sourceHash ||
      String(existingByKey.title) !== parsed.title ||
      String(existingByKey.source_type) !== parsed.sourceType ||
      String(existingByKey.license) !== parsed.license ||
      (existingByKey.uri ?? undefined) !== parsed.uri ||
      String(existingByKey.created_by) !== actorId
    ) throw new KnowledgeStoreError("KNOWLEDGE_IDEMPOTENCY_CONFLICT", "This source creation key was already used with different data.");
    return { source: mapSource(db, existingByKey), replayed: true };
  }
  const duplicate = db.prepare("SELECT * FROM knowledge_sources WHERE organization_id=? AND venture_id=? AND source_hash=? AND source_type=? AND title=? AND license=? AND COALESCE(uri, '')=COALESCE(?, '')")
    .get(parsed.scope.organizationId, parsed.scope.ventureId, sourceHash, parsed.sourceType, parsed.title, parsed.license, parsed.uri ?? null) as Row | undefined;
  if (duplicate) return { source: mapSource(db, duplicate), replayed: true };

  const sourceId = randomUUID();
  const now = new Date().toISOString();
  const chunks = chunkDocument(parsed.content);
  if (!chunks.length) throw new KnowledgeStoreError("KNOWLEDGE_EMPTY_DOCUMENT", "The source does not contain searchable text.");
  db.prepare(`
    INSERT INTO knowledge_sources(id, organization_id, venture_id, source_type, title, uri, license, review_status, source_hash, idempotency_key, created_by, created_at, updated_at)
    VALUES(?,?,?,?,?,? ,?,'pending_review',?,?,?,?,?)
  `).run(
    sourceId,
    parsed.scope.organizationId,
    parsed.scope.ventureId,
    parsed.sourceType,
    parsed.title,
    parsed.uri ?? null,
    parsed.license,
    sourceHash,
    parsed.idempotencyKey,
    actorId,
    now,
    now
  );
  db.prepare("INSERT INTO knowledge_documents(source_id, format, content, content_hash, created_at) VALUES(?, 'markdown', ?, ?, ?)")
    .run(sourceId, parsed.content, sourceHash, now);
  const insertChunk = db.prepare(`
    INSERT INTO knowledge_chunks(id, source_id, organization_id, venture_id, ordinal, content, start_offset, end_offset, created_at)
    VALUES(?,?,?,?,?,?,?,?,?)
  `);
  for (const chunk of chunks) {
    insertChunk.run(
      randomUUID(),
      sourceId,
      parsed.scope.organizationId,
      parsed.scope.ventureId,
      chunk.ordinal,
      chunk.content,
      chunk.startOffset,
      chunk.endOffset,
      now
    );
  }
  appendEvent(db, {
    sourceId,
    organizationId: parsed.scope.organizationId,
    ventureId: parsed.scope.ventureId,
    eventType: "source.created",
    actorId,
    details: { sourceType: parsed.sourceType, sourceHash, chunkCount: chunks.length, license: parsed.license }
  });
  return { source: mapSource(db, db.prepare("SELECT * FROM knowledge_sources WHERE id=?").get(sourceId) as Row), replayed: false };
}

export function listKnowledgeSources(
  db: Database.Database,
  scope: { organizationId: string; ventureId: string },
  limit: number
): KnowledgeSourceRecord[] {
  const rows = db.prepare(`
    SELECT * FROM knowledge_sources
    WHERE organization_id=? AND venture_id=?
    ORDER BY updated_at DESC, id DESC LIMIT ?
  `).all(scope.organizationId, scope.ventureId, limit) as Row[];
  return rows.map(row => mapSource(db, row));
}

export function reviewKnowledgeSource(
  db: Database.Database,
  input: { scope: { organizationId: string; ventureId: string }; sourceId: string; decision: KnowledgeReviewStatus; reason: string },
  actorId: string
): KnowledgeSourceRecord {
  const row = db.prepare("SELECT * FROM knowledge_sources WHERE id=? AND organization_id=? AND venture_id=?")
    .get(input.sourceId, input.scope.organizationId, input.scope.ventureId) as Row | undefined;
  if (!row) throw new KnowledgeStoreError("KNOWLEDGE_SOURCE_NOT_FOUND", "The knowledge source does not exist in this venture.");
  const currentStatus = String(row.review_status) as KnowledgeReviewStatus;
  if (currentStatus === input.decision) return mapSource(db, row);
  if (currentStatus === "archived" || (currentStatus !== "pending_review" && input.decision !== "archived")) {
    throw new KnowledgeStoreError("KNOWLEDGE_REVIEW_CONFLICT", "Only pending sources can be approved or rejected; active sources can be archived.");
  }
  const now = new Date().toISOString();
  db.prepare("UPDATE knowledge_sources SET review_status=?, updated_at=? WHERE id=?").run(input.decision, now, input.sourceId);
  appendEvent(db, {
    sourceId: input.sourceId,
    organizationId: input.scope.organizationId,
    ventureId: input.scope.ventureId,
    eventType: `source.${input.decision}`,
    actorId,
    details: { fromStatus: currentStatus, toStatus: input.decision, reason: input.reason }
  });
  return mapSource(db, db.prepare("SELECT * FROM knowledge_sources WHERE id=?").get(input.sourceId) as Row);
}

export function getApprovedKnowledgeChunks(
  db: Database.Database,
  scope: { organizationId: string; ventureId: string },
  sourceId: string
): KnowledgeChunk[] {
  const source = db.prepare("SELECT review_status FROM knowledge_sources WHERE id=? AND organization_id=? AND venture_id=?")
    .get(sourceId, scope.organizationId, scope.ventureId) as Row | undefined;
  if (!source) throw new KnowledgeStoreError("KNOWLEDGE_SOURCE_NOT_FOUND", "The knowledge source does not exist in this venture.");
  if (source.review_status !== "approved") {
    throw new KnowledgeStoreError("KNOWLEDGE_SOURCE_NOT_APPROVED", "Approve this source before indexing it for retrieval.");
  }
  return db.prepare("SELECT id, ordinal, content, start_offset, end_offset FROM knowledge_chunks WHERE source_id=? AND organization_id=? AND venture_id=? ORDER BY ordinal")
    .all(sourceId, scope.organizationId, scope.ventureId)
    .map((row: Row) => ({
      id: String(row.id),
      ordinal: Number(row.ordinal),
      content: String(row.content),
      startOffset: Number(row.start_offset),
      endOffset: Number(row.end_offset)
    }));
}

export function saveKnowledgeEmbeddings(
  db: Database.Database,
  input: {
    scope: { organizationId: string; ventureId: string };
    sourceId: string;
    providerType: "ollama" | "nvidia-nim";
    modelId: string;
    embeddings: Array<{ chunkId: string; vector: number[] }>;
  },
  actorId: string
): number {
  if (!input.embeddings.length || input.embeddings.length > 10_000) {
    throw new KnowledgeStoreError("KNOWLEDGE_EMBEDDING_INVALID", "The embedding batch is empty or exceeds the supported chunk count.");
  }
  const source = db.prepare("SELECT review_status FROM knowledge_sources WHERE id=? AND organization_id=? AND venture_id=?")
    .get(input.sourceId, input.scope.organizationId, input.scope.ventureId) as Row | undefined;
  if (!source) throw new KnowledgeStoreError("KNOWLEDGE_SOURCE_NOT_FOUND", "The knowledge source does not exist in this venture.");
  if (source.review_status !== "approved") throw new KnowledgeStoreError("KNOWLEDGE_SOURCE_NOT_APPROVED", "Approve this source before saving embeddings.");
  const chunks = db.prepare("SELECT id FROM knowledge_chunks WHERE source_id=? AND organization_id=? AND venture_id=?")
    .all(input.sourceId, input.scope.organizationId, input.scope.ventureId) as Row[];
  const allowedIds = new Set(chunks.map(row => String(row.id)));
  const dimensions = input.embeddings[0]?.vector.length ?? 0;
  if (!dimensions || dimensions > 32768 || input.embeddings.length !== chunks.length || new Set(input.embeddings.map(item => item.chunkId)).size !== chunks.length || input.embeddings.some(item =>
    !allowedIds.has(item.chunkId) || item.vector.length !== dimensions || item.vector.some(value => !Number.isFinite(value))
  )) {
    throw new KnowledgeStoreError("KNOWLEDGE_EMBEDDING_INVALID", "Embedding vectors must be finite, dimensionally consistent and belong to this source.");
  }
  const now = new Date().toISOString();
  const upsert = db.prepare(`
    INSERT INTO knowledge_embeddings(id, source_id, chunk_id, organization_id, venture_id, provider_type, model_id, dimensions, vector_json, created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(chunk_id, provider_type, model_id) DO UPDATE SET
      dimensions=excluded.dimensions, vector_json=excluded.vector_json, created_at=excluded.created_at
  `);
  for (const item of input.embeddings) {
    upsert.run(
      randomUUID(), input.sourceId, item.chunkId, input.scope.organizationId, input.scope.ventureId,
      input.providerType, input.modelId, dimensions, JSON.stringify(item.vector), now
    );
  }
  appendEvent(db, {
    sourceId: input.sourceId,
    organizationId: input.scope.organizationId,
    ventureId: input.scope.ventureId,
    eventType: "source.embedded",
    actorId,
    details: { providerType: input.providerType, modelId: input.modelId, dimensions, chunkCount: input.embeddings.length }
  });
  return input.embeddings.length;
}

function ftsExpression(query: string): string {
  const terms = query.match(/[\p{L}\p{N}_]+/gu) ?? [];
  return [...new Set(terms)].slice(0, 12).map(term => `"${term.replace(/"/g, '""')}"`).join(" OR ");
}

type SearchRow = Row & {
  chunk_id: string;
  source_id: string;
  title: string;
  source_type: string;
  license: string;
  content: string;
  start_offset: number;
  end_offset: number;
};

export function searchKnowledgeFullText(
  db: Database.Database,
  scope: { organizationId: string; ventureId: string },
  query: string,
  limit: number
): KnowledgeSearchResult[] {
  const expression = ftsExpression(query);
  if (!expression) return [];
  const rows = db.prepare(`
    SELECT c.id AS chunk_id, s.id AS source_id, s.title, s.source_type, s.uri, s.license,
      c.content, c.start_offset, c.end_offset, bm25(knowledge_chunks_fts) AS rank
    FROM knowledge_chunks_fts
    JOIN knowledge_chunks c ON c.id=knowledge_chunks_fts.chunk_id
    JOIN knowledge_sources s ON s.id=c.source_id
    WHERE knowledge_chunks_fts MATCH ?
      AND c.organization_id=? AND c.venture_id=?
      AND s.review_status='approved'
    ORDER BY rank ASC LIMIT ?
  `).all(expression, scope.organizationId, scope.ventureId, limit) as SearchRow[];
  return rows.map(row => ({
    chunkId: row.chunk_id,
    sourceId: row.source_id,
    title: row.title,
    sourceType: row.source_type as KnowledgeSourceType,
    ...(row.uri ? { uri: String(row.uri) } : {}),
    license: row.license,
    content: row.content,
    startOffset: Number(row.start_offset),
    endOffset: Number(row.end_offset),
    matchType: "full_text",
    score: -Number(row.rank)
  }));
}

export function searchKnowledgeSemantic(
  db: Database.Database,
  scope: { organizationId: string; ventureId: string },
  providerType: "ollama" | "nvidia-nim",
  modelId: string,
  queryVector: number[],
  limit: number
): KnowledgeSearchResult[] {
  const rows = db.prepare(`
    SELECT e.chunk_id, e.vector_json, c.source_id, c.content, c.start_offset, c.end_offset,
      s.title, s.source_type, s.uri, s.license
    FROM knowledge_embeddings e
    JOIN knowledge_chunks c ON c.id=e.chunk_id
    JOIN knowledge_sources s ON s.id=c.source_id
    WHERE e.organization_id=? AND e.venture_id=?
      AND e.provider_type=? AND e.model_id=? AND e.dimensions=?
      AND s.review_status='approved'
  `).all(scope.organizationId, scope.ventureId, providerType, modelId, queryVector.length) as Row[];
  const queryNorm = Math.sqrt(queryVector.reduce((sum, value) => sum + value * value, 0));
  if (!queryNorm) return [];
  const scored = rows.flatMap(row => {
    try {
      const vector = JSON.parse(String(row.vector_json)) as number[];
      if (!Array.isArray(vector) || vector.length !== queryVector.length || vector.some(value => !Number.isFinite(value))) return [];
      const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
      if (!norm) return [];
      const dot = vector.reduce((sum, value, index) => sum + value * queryVector[index]!, 0);
      return [{
        chunkId: String(row.chunk_id),
        sourceId: String(row.source_id),
        title: String(row.title),
        sourceType: String(row.source_type) as KnowledgeSourceType,
        ...(row.uri ? { uri: String(row.uri) } : {}),
        license: String(row.license),
        content: String(row.content),
        startOffset: Number(row.start_offset),
        endOffset: Number(row.end_offset),
        matchType: "semantic" as const,
        score: dot / (norm * queryNorm)
      }];
    } catch {
      return [];
    }
  });
  return scored.sort((a, b) => b.score - a.score).slice(0, limit);
}

export function getKnowledgeSourceContent(
  db: Database.Database,
  scope: { organizationId: string; ventureId: string },
  sourceId: string
): { source: KnowledgeSourceRecord; content: string } | null {
  const row = db.prepare("SELECT * FROM knowledge_sources WHERE id=? AND organization_id=? AND venture_id=?")
    .get(sourceId, scope.organizationId, scope.ventureId) as Row | undefined;
  if (!row) return null;
  const document = db.prepare("SELECT content FROM knowledge_documents WHERE source_id=?").get(sourceId) as Row | undefined;
  if (!document) return null;
  return { source: mapSource(db, row), content: String(document.content) };
}
