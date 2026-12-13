import { createHash, randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import {
  knowledgeClaimCreateCommandSchema,
  knowledgeClaimRecordSchema,
  knowledgeClaimReviewCommandSchema,
  knowledgeEntityCreateCommandSchema,
  knowledgeEntityRecordSchema,
  knowledgeEntitiesListCommandSchema,
  knowledgeClaimsListCommandSchema,
  knowledgeGraphQueryCommandSchema,
  knowledgeGraphResultSchema,
  knowledgeGraphEdgeSchema,
  knowledgeGraphNodeSchema,
  type KnowledgeClaimRecord,
  type KnowledgeEntityRecord,
  type KnowledgeGraphResult
} from "@sidon/contracts";

type Row = Record<string, unknown>;

export class KnowledgeGraphError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "KnowledgeGraphError";
  }
}

function normalizeName(value: string): string {
  return value.normalize("NFKC").trim().replace(/\s+/gu, " ").toLocaleLowerCase("en");
}

function digest(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value), "utf8").digest("hex");
}

export function initializeKnowledgeGraph(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS knowledge_entities (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL,
      venture_id TEXT NOT NULL,
      entity_type TEXT NOT NULL CHECK(entity_type IN ('person','organization','venture','project','concept','technology','agent','skill','document','other')),
      canonical_name TEXT NOT NULL CHECK(length(canonical_name) BETWEEN 1 AND 200),
      normalized_name TEXT NOT NULL CHECK(length(normalized_name) BETWEEN 1 AND 200),
      description TEXT NOT NULL DEFAULT '' CHECK(length(description) <= 1000),
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(organization_id, venture_id, id),
      UNIQUE(organization_id, venture_id, entity_type, normalized_name),
      FOREIGN KEY(organization_id, venture_id) REFERENCES ventures(organization_id, id)
    );

    CREATE TABLE IF NOT EXISTS knowledge_claims (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL,
      venture_id TEXT NOT NULL,
      subject_entity_id TEXT NOT NULL,
      predicate TEXT NOT NULL CHECK(length(predicate) BETWEEN 1 AND 120),
      object_entity_id TEXT,
      object_text TEXT,
      request_digest TEXT NOT NULL CHECK(length(request_digest) = 64),
      idempotency_key TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      CHECK((object_entity_id IS NOT NULL AND object_text IS NULL) OR (object_entity_id IS NULL AND object_text IS NOT NULL)),
      UNIQUE(organization_id, venture_id, id),
      UNIQUE(organization_id, venture_id, idempotency_key),
      FOREIGN KEY(organization_id, venture_id, subject_entity_id) REFERENCES knowledge_entities(organization_id, venture_id, id),
      FOREIGN KEY(organization_id, venture_id, object_entity_id) REFERENCES knowledge_entities(organization_id, venture_id, id),
      FOREIGN KEY(organization_id, venture_id) REFERENCES ventures(organization_id, id)
    );

    CREATE TABLE IF NOT EXISTS knowledge_evidence (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL,
      venture_id TEXT NOT NULL,
      claim_id TEXT NOT NULL,
      document_id TEXT NOT NULL,
      chunk_id TEXT NOT NULL,
      start_offset INTEGER NOT NULL CHECK(start_offset >= 0),
      end_offset INTEGER NOT NULL CHECK(end_offset > start_offset),
      excerpt TEXT NOT NULL CHECK(length(excerpt) BETWEEN 1 AND 500),
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(organization_id, venture_id, id),
      FOREIGN KEY(organization_id, venture_id, claim_id) REFERENCES knowledge_claims(organization_id, venture_id, id),
      FOREIGN KEY(document_id) REFERENCES knowledge_documents(id),
      FOREIGN KEY(chunk_id) REFERENCES knowledge_chunks(id),
      FOREIGN KEY(organization_id, venture_id) REFERENCES ventures(organization_id, id)
    );

    CREATE TABLE IF NOT EXISTS knowledge_claim_reviews (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL,
      venture_id TEXT NOT NULL,
      claim_id TEXT NOT NULL,
      decision TEXT NOT NULL CHECK(decision IN ('accepted','rejected')),
      rationale TEXT NOT NULL CHECK(length(rationale) BETWEEN 1 AND 1000),
      reviewed_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY(organization_id, venture_id, claim_id) REFERENCES knowledge_claims(organization_id, venture_id, id),
      FOREIGN KEY(organization_id, venture_id) REFERENCES ventures(organization_id, id)
    );

    CREATE INDEX IF NOT EXISTS knowledge_claims_scope_created_idx
      ON knowledge_claims(organization_id, venture_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS knowledge_evidence_claim_idx
      ON knowledge_evidence(organization_id, venture_id, claim_id);
    CREATE INDEX IF NOT EXISTS knowledge_claim_reviews_latest_idx
      ON knowledge_claim_reviews(organization_id, venture_id, claim_id, created_at DESC, id DESC);

    CREATE TRIGGER IF NOT EXISTS knowledge_evidence_scope_insert
      BEFORE INSERT ON knowledge_evidence
      WHEN NOT EXISTS (
        SELECT 1 FROM knowledge_chunks c
        JOIN knowledge_documents d ON d.id=c.document_id
        WHERE c.id=NEW.chunk_id AND c.document_id=NEW.document_id
          AND d.organization_id=NEW.organization_id AND d.venture_id=NEW.venture_id
      ) BEGIN
        SELECT RAISE(ABORT, 'knowledge evidence must reference a chunk in the same scoped document');
      END;

    CREATE TRIGGER IF NOT EXISTS knowledge_entities_no_update
      BEFORE UPDATE ON knowledge_entities BEGIN SELECT RAISE(ABORT, 'knowledge entities are immutable'); END;
    CREATE TRIGGER IF NOT EXISTS knowledge_entities_no_delete
      BEFORE DELETE ON knowledge_entities BEGIN SELECT RAISE(ABORT, 'knowledge entities are retained'); END;
    CREATE TRIGGER IF NOT EXISTS knowledge_claims_no_update
      BEFORE UPDATE ON knowledge_claims BEGIN SELECT RAISE(ABORT, 'knowledge claims are immutable'); END;
    CREATE TRIGGER IF NOT EXISTS knowledge_claims_no_delete
      BEFORE DELETE ON knowledge_claims BEGIN SELECT RAISE(ABORT, 'knowledge claims are retained'); END;
    CREATE TRIGGER IF NOT EXISTS knowledge_evidence_no_update
      BEFORE UPDATE ON knowledge_evidence BEGIN SELECT RAISE(ABORT, 'knowledge evidence is immutable'); END;
    CREATE TRIGGER IF NOT EXISTS knowledge_evidence_no_delete
      BEFORE DELETE ON knowledge_evidence BEGIN SELECT RAISE(ABORT, 'knowledge evidence is retained'); END;
    CREATE TRIGGER IF NOT EXISTS knowledge_claim_reviews_no_update
      BEFORE UPDATE ON knowledge_claim_reviews BEGIN SELECT RAISE(ABORT, 'knowledge claim reviews are immutable'); END;
    CREATE TRIGGER IF NOT EXISTS knowledge_claim_reviews_no_delete
      BEFORE DELETE ON knowledge_claim_reviews BEGIN SELECT RAISE(ABORT, 'knowledge claim reviews are retained'); END;
  `);
}

function mapEntity(row: Row): KnowledgeEntityRecord {
  return knowledgeEntityRecordSchema.parse({
    id: String(row.id),
    scope: { organizationId: String(row.organization_id), ventureId: String(row.venture_id) },
    entityType: String(row.entity_type),
    canonicalName: String(row.canonical_name),
    normalizedName: String(row.normalized_name),
    description: String(row.description),
    createdBy: String(row.created_by),
    createdAt: String(row.created_at)
  });
}

function mapClaim(db: Database.Database, row: Row): KnowledgeClaimRecord {
  const evidence = db.prepare(`
    SELECT e.id, e.document_id, e.chunk_id, e.start_offset, e.end_offset, e.excerpt, e.created_at,
      d.source_id, d.title AS document_title, d.media_type,
      s.title AS source_title, s.source_type, s.origin AS source_origin, s.owner AS source_owner,
      s.license AS source_license, s.usage_constraints AS source_usage_constraints, s.original_uri AS source_original_uri
    FROM knowledge_evidence e
    JOIN knowledge_documents d ON d.id=e.document_id
    JOIN knowledge_sources s ON s.id=d.source_id
    WHERE e.claim_id=?
    ORDER BY e.created_at ASC, e.id ASC
  `).all(String(row.id)) as Row[];
  const reviews = db.prepare(`
    SELECT id, decision, rationale, reviewed_by, created_at
    FROM knowledge_claim_reviews WHERE claim_id=?
    ORDER BY created_at DESC, id DESC LIMIT 100
  `).all(String(row.id)) as Row[];
  const latest = reviews[0];
  return knowledgeClaimRecordSchema.parse({
    id: String(row.id),
    scope: { organizationId: String(row.organization_id), ventureId: String(row.venture_id) },
    subjectEntityId: String(row.subject_entity_id),
    predicate: String(row.predicate),
    ...(row.object_entity_id == null ? {} : { objectEntityId: String(row.object_entity_id) }),
    ...(row.object_text == null ? {} : { objectText: String(row.object_text) }),
    status: latest ? String(latest.decision) : "proposed",
    evidenceCount: evidence.length,
    evidence: evidence.map(item => ({
      id: String(item.id), sourceId: String(item.source_id), documentId: String(item.document_id),
      chunkId: String(item.chunk_id), sourceTitle: String(item.source_title),
      documentTitle: String(item.document_title), sourceType: String(item.source_type),
      sourceOrigin: String(item.source_origin),
      ...(item.source_owner == null ? {} : { sourceOwner: String(item.source_owner) }),
      sourceLicense: String(item.source_license),
      sourceUsageConstraints: String(item.source_usage_constraints),
      ...(item.source_original_uri == null ? {} : { sourceOriginalUri: String(item.source_original_uri) }),
      mediaType: String(item.media_type), startOffset: Number(item.start_offset),
      endOffset: Number(item.end_offset), excerpt: String(item.excerpt), createdAt: String(item.created_at)
    })),
    reviews: [...reviews].reverse().map(item => ({
      id: String(item.id), decision: String(item.decision), rationale: String(item.rationale),
      reviewedBy: String(item.reviewed_by), createdAt: String(item.created_at)
    })),
    createdBy: String(row.created_by),
    createdAt: String(row.created_at),
    ...(latest ? { reviewedBy: String(latest.reviewed_by), reviewedAt: String(latest.created_at), reviewRationale: String(latest.rationale) } : {})
  });
}

export function createKnowledgeEntity(db: Database.Database, input: unknown, actorId: string): KnowledgeEntityRecord {
  const parsed = knowledgeEntityCreateCommandSchema.parse(input);
  const normalizedName = normalizeName(parsed.canonicalName);
  const existing = db.prepare(`
    SELECT * FROM knowledge_entities
    WHERE organization_id=? AND venture_id=? AND entity_type=? AND normalized_name=?
  `).get(parsed.scope.organizationId, parsed.scope.ventureId, parsed.entityType, normalizedName) as Row | undefined;
  if (existing) {
    if (String(existing.description) !== parsed.description) {
      throw new KnowledgeGraphError("KNOWLEDGE_ENTITY_CONFLICT", "An entity with this normalized name already exists with different details.");
    }
    return mapEntity(existing);
  }
  const record = {
    id: randomUUID(), workspace_id: parsed.scope.organizationId, organization_id: parsed.scope.organizationId, venture_id: parsed.scope.ventureId,
    entity_type: parsed.entityType, canonical_name: parsed.canonicalName, normalized_name: normalizedName,
    description: parsed.description, created_by: actorId, created_at: new Date().toISOString()
  };
  db.prepare(`
    INSERT INTO knowledge_entities(id,workspace_id,organization_id,venture_id,entity_type,canonical_name,normalized_name,description,created_by,created_at)
    VALUES(@id,@workspace_id,@organization_id,@venture_id,@entity_type,@canonical_name,@normalized_name,@description,@created_by,@created_at)
  `).run(record);
  return mapEntity(record);
}

export function createKnowledgeClaim(db: Database.Database, input: unknown, actorId: string): { claim: KnowledgeClaimRecord; replayed: boolean } {
  const parsed = knowledgeClaimCreateCommandSchema.parse(input);
  const requestDigest = digest(parsed);
  const existing = db.prepare(`
    SELECT c.*, (SELECT COUNT(*) FROM knowledge_evidence e WHERE e.claim_id=c.id) AS evidence_count
    FROM knowledge_claims c
    WHERE c.organization_id=? AND c.venture_id=? AND c.idempotency_key=?
  `).get(parsed.scope.organizationId, parsed.scope.ventureId, parsed.idempotencyKey) as Row | undefined;
  if (existing) {
    if (String(existing.request_digest) !== requestDigest || String(existing.created_by) !== actorId) {
      throw new KnowledgeGraphError("IDEMPOTENCY_CONFLICT", "This claim ingestion key was already used with different evidence or claim data.");
    }
    return { claim: mapClaim(db, existing), replayed: true };
  }

  const subject = db.prepare("SELECT id FROM knowledge_entities WHERE id=? AND organization_id=? AND venture_id=?")
    .get(parsed.subjectEntityId, parsed.scope.organizationId, parsed.scope.ventureId);
  if (!subject) throw new KnowledgeGraphError("KNOWLEDGE_ENTITY_NOT_FOUND", "The subject entity does not exist in this venture.");
  if (parsed.object.type === "entity") {
    const object = db.prepare("SELECT id FROM knowledge_entities WHERE id=? AND organization_id=? AND venture_id=?")
      .get(parsed.object.entityId, parsed.scope.organizationId, parsed.scope.ventureId);
    if (!object) throw new KnowledgeGraphError("KNOWLEDGE_ENTITY_NOT_FOUND", "The object entity does not exist in this venture.");
  }

  for (const evidence of parsed.evidence) {
    const chunk = db.prepare(`
      SELECT c.content, c.document_id, c.start_offset, c.end_offset, d.organization_id, d.venture_id
      FROM knowledge_chunks c JOIN knowledge_documents d ON d.id=c.document_id
      WHERE c.id=?
    `).get(evidence.chunkId) as Row | undefined;
    if (!chunk || String(chunk.document_id) !== evidence.documentId ||
        String(chunk.organization_id) !== parsed.scope.organizationId ||
        String(chunk.venture_id) !== parsed.scope.ventureId) {
      throw new KnowledgeGraphError("KNOWLEDGE_EVIDENCE_NOT_FOUND", "Evidence must reference a chunk in this venture.");
    }
    const content = String(chunk.content);
    const localStart = evidence.startOffset - Number(chunk.start_offset);
    const localEnd = evidence.endOffset - Number(chunk.start_offset);
    if (localStart < 0 || localEnd > content.length || evidence.endOffset > Number(chunk.end_offset) ||
        content.slice(localStart, localEnd) !== evidence.excerpt) {
      throw new KnowledgeGraphError("KNOWLEDGE_EVIDENCE_MISMATCH", "Evidence excerpt must exactly match the cited source chunk offsets.");
    }
  }

  const now = new Date().toISOString();
  const claimId = randomUUID();
  db.prepare(`
    INSERT INTO knowledge_claims(
      id,workspace_id,organization_id,venture_id,subject_entity_id,predicate,object_entity_id,object_text,
      request_digest,idempotency_key,created_by,created_at
    ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
  `).run(
    claimId, parsed.scope.organizationId, parsed.scope.organizationId, parsed.scope.ventureId, parsed.subjectEntityId, parsed.predicate,
    parsed.object.type === "entity" ? parsed.object.entityId : null,
    parsed.object.type === "text" ? parsed.object.text : null,
    requestDigest, parsed.idempotencyKey, actorId, now
  );
  const insertEvidence = db.prepare(`
    INSERT INTO knowledge_evidence(
      id,workspace_id,organization_id,venture_id,claim_id,document_id,chunk_id,start_offset,end_offset,excerpt,created_by,created_at
    ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
  `);
  for (const evidence of parsed.evidence) {
    insertEvidence.run(
      randomUUID(), parsed.scope.organizationId, parsed.scope.organizationId, parsed.scope.ventureId, claimId,
      evidence.documentId, evidence.chunkId, evidence.startOffset, evidence.endOffset,
      evidence.excerpt, actorId, now
    );
  }
  const row = db.prepare(`
    SELECT c.*, (SELECT COUNT(*) FROM knowledge_evidence e WHERE e.claim_id=c.id) AS evidence_count
    FROM knowledge_claims c WHERE c.id=?
  `).get(claimId) as Row;
  return { claim: mapClaim(db, row), replayed: false };
}

export function reviewKnowledgeClaim(db: Database.Database, input: unknown, actorId: string): KnowledgeClaimRecord {
  const parsed = knowledgeClaimReviewCommandSchema.parse(input);
  const claim = db.prepare(`
    SELECT c.*, (SELECT COUNT(*) FROM knowledge_evidence e WHERE e.claim_id=c.id) AS evidence_count
    FROM knowledge_claims c WHERE c.id=? AND c.organization_id=? AND c.venture_id=?
  `).get(parsed.claimId, parsed.scope.organizationId, parsed.scope.ventureId) as Row | undefined;
  if (!claim) throw new KnowledgeGraphError("KNOWLEDGE_CLAIM_NOT_FOUND", "The knowledge claim does not exist.");
  if (Number(claim.evidence_count) < 1) throw new KnowledgeGraphError("KNOWLEDGE_EVIDENCE_REQUIRED", "A claim cannot be reviewed without source evidence.");
  db.prepare(`
    INSERT INTO knowledge_claim_reviews(id,workspace_id,organization_id,venture_id,claim_id,decision,rationale,reviewed_by,created_at)
    VALUES(?,?,?,?,?,?,?,?,?)
  `).run(
    randomUUID(), parsed.scope.organizationId, parsed.scope.organizationId, parsed.scope.ventureId, parsed.claimId,
    parsed.decision, parsed.rationale, actorId, new Date().toISOString()
  );
  const updated = db.prepare(`
    SELECT c.*, (SELECT COUNT(*) FROM knowledge_evidence e WHERE e.claim_id=c.id) AS evidence_count
    FROM knowledge_claims c WHERE c.id=?
  `).get(parsed.claimId) as Row;
  return mapClaim(db, updated);
}

export function listKnowledgeClaims(db: Database.Database, input: unknown): KnowledgeClaimRecord[] {
  const parsed = knowledgeClaimsListCommandSchema.parse(input);
  const rows = db.prepare(`
    SELECT c.*, (SELECT COUNT(*) FROM knowledge_evidence e WHERE e.claim_id=c.id) AS evidence_count
    FROM knowledge_claims c
    WHERE c.organization_id=? AND c.venture_id=?
    ORDER BY c.created_at DESC, c.id DESC LIMIT ?
  `).all(parsed.scope.organizationId, parsed.scope.ventureId, parsed.limit) as Row[];
  return rows.map(row => mapClaim(db, row));
}

export function getKnowledgeGraph(db: Database.Database, input: unknown): KnowledgeGraphResult {
  const parsed = knowledgeGraphQueryCommandSchema.parse(input);
  const edges = db.prepare(`
    SELECT c.id, c.subject_entity_id, c.object_entity_id, c.predicate,
      COUNT(e.id) AS evidence_count, r.created_at AS reviewed_at
    FROM knowledge_claims c
    JOIN knowledge_claim_reviews r ON r.claim_id=c.id AND r.decision='accepted'
    JOIN knowledge_evidence e ON e.claim_id=c.id
    WHERE c.organization_id=? AND c.venture_id=? AND c.object_entity_id IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM knowledge_claim_reviews newer
        WHERE newer.claim_id=c.id AND (
          newer.created_at > r.created_at OR
          (newer.created_at = r.created_at AND newer.id > r.id)
        )
      )
    GROUP BY c.id
    ORDER BY r.created_at DESC, c.id DESC
    LIMIT ?
  `).all(parsed.scope.organizationId, parsed.scope.ventureId, parsed.limit) as Row[];
  const nodeIds = [...new Set(edges.flatMap(edge => [String(edge.subject_entity_id), String(edge.object_entity_id)]))];
  const nodes = nodeIds.length ? db.prepare(`
    SELECT id, entity_type, canonical_name, description
    FROM knowledge_entities WHERE organization_id=? AND venture_id=?
      AND id IN (${nodeIds.map(() => "?").join(",")})
  `).all(parsed.scope.organizationId, parsed.scope.ventureId, ...nodeIds) as Row[] : [];
  return knowledgeGraphResultSchema.parse({
    nodes: nodes.map(row => knowledgeGraphNodeSchema.parse({
      id: String(row.id), entityType: String(row.entity_type),
      canonicalName: String(row.canonical_name), description: String(row.description)
    })),
    edges: edges.map(row => knowledgeGraphEdgeSchema.parse({
      id: String(row.id), sourceEntityId: String(row.subject_entity_id),
      targetEntityId: String(row.object_entity_id), predicate: String(row.predicate),
      evidenceCount: Number(row.evidence_count), reviewedAt: String(row.reviewed_at)
    }))
  });
}

export function listKnowledgeEntities(db: Database.Database, input: unknown): KnowledgeEntityRecord[] {
  const parsed = knowledgeEntitiesListCommandSchema.parse(input);
  const rows = db.prepare(`
    SELECT * FROM knowledge_entities
    WHERE organization_id=? AND venture_id=?
    ORDER BY created_at DESC, id DESC LIMIT ?
  `).all(parsed.scope.organizationId, parsed.scope.ventureId, parsed.limit) as Row[];
  return rows.map(mapEntity);
}
