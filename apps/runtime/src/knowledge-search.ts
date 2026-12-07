import Database from "better-sqlite3";
import {
  knowledgeSearchCommandSchema,
  knowledgeSearchResultSchema,
  type KnowledgeSearchCommand,
  type KnowledgeSearchResult
} from "@sidon/contracts";

type Row = Record<string, unknown>;

export function initializeKnowledgeSearch(db: Database.Database): void {
  db.exec(\`
    CREATE VIRTUAL TABLE IF NOT EXISTS knowledge_chunks_fts USING fts5(
      content,
      content='knowledge_chunks',
      content_rowid='rowid',
      tokenize='unicode61 remove_diacritics 2'
    );
    CREATE TRIGGER IF NOT EXISTS knowledge_chunks_fts_insert
      AFTER INSERT ON knowledge_chunks BEGIN
        INSERT INTO knowledge_chunks_fts(rowid, content) VALUES (new.rowid, new.content);
      END;
    INSERT INTO knowledge_chunks_fts(knowledge_chunks_fts) VALUES('rebuild');
  \`);
}

function toMatchExpression(query: string): string {
  const tokens = [...new Set(query.match(/[\p{L}\p{N}]+/gu) ?? [])].slice(0, 12);
  if (!tokens.length) return "";
  return tokens.map(token => \`"\${token.replaceAll('"', '""')}"\`).join(" AND ");
}

export function searchKnowledgeChunks(db: Database.Database, input: unknown): KnowledgeSearchResult[] {
  const parsed = knowledgeSearchCommandSchema.parse(input) as KnowledgeSearchCommand;
  const match = toMatchExpression(parsed.query);
  if (!match) return [];
  const rows = db.prepare(\`
    SELECT s.id AS source_id, d.id AS document_id, c.id AS chunk_id,
      s.title AS source_title, d.title AS document_title, s.source_type, d.media_type,
      c.ordinal AS chunk_ordinal,
      snippet(knowledge_chunks_fts, 0, '‹', '›', ' … ', 20) AS snippet,
      c.start_offset, c.end_offset, bm25(knowledge_chunks_fts) AS relevance, c.created_at
    FROM knowledge_chunks_fts
    JOIN knowledge_chunks c ON c.rowid = knowledge_chunks_fts.rowid
    JOIN knowledge_documents d ON d.id = c.document_id
    JOIN knowledge_sources s ON s.id = d.source_id
    WHERE knowledge_chunks_fts MATCH ?
      AND d.organization_id = ? AND d.venture_id = ?
    ORDER BY relevance ASC, c.document_id ASC, c.ordinal ASC
    LIMIT ?
  \`).all(match, parsed.scope.organizationId, parsed.scope.ventureId, parsed.limit) as Row[];
  return rows.map(row => knowledgeSearchResultSchema.parse({
    sourceId: String(row.source_id), documentId: String(row.document_id), chunkId: String(row.chunk_id),
    sourceTitle: String(row.source_title), documentTitle: String(row.document_title),
    sourceType: String(row.source_type), mediaType: String(row.media_type),
    chunkOrdinal: Number(row.chunk_ordinal), snippet: String(row.snippet),
    startOffset: Number(row.start_offset), endOffset: Number(row.end_offset),
    relevance: Number(row.relevance), createdAt: String(row.created_at)
  }));
}
