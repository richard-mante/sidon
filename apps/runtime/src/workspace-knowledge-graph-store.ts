import { createHash, randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import {
  knowledgeGraphEdgeSchema,
  knowledgeGraphNodeSchema,
  knowledgeGraphResultSchema,
  workspaceKnowledgeClaimCreateCommandSchema,
  workspaceKnowledgeClaimListCommandSchema,
  workspaceKnowledgeClaimRecordSchema,
  workspaceKnowledgeClaimReviewCommandSchema,
  workspaceKnowledgeEntityCreateCommandSchema,
  workspaceKnowledgeEntityListCommandSchema,
  workspaceKnowledgeEntityRecordSchema,
  workspaceKnowledgeGraphQueryCommandSchema,
  type WorkspaceKnowledgeClaimRecord,
  type WorkspaceKnowledgeEntityRecord
} from "@sidon/contracts";

type Row = Record<string, unknown>;

export class WorkspaceKnowledgeGraphError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "WorkspaceKnowledgeGraphError";
  }
}

function normalizeName(value: string): string {
  return value.normalize("NFKC").trim().replace(/\\s+/gu, " ").toLocaleLowerCase("en");
}

function digest(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value), "utf8").digest("hex");
}

/** Migration 20: make graph records workspace-owned while preserving venture history. */
export function migrateKnowledgeGraphToWorkspaceContext(db: Database.Database): void {
  db.exec(`
    CREATE TABLE knowledge_entities_workspace_migrated (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id),
      organization_id TEXT,
      venture_id TEXT,
      entity_type TEXT NOT NULL CHECK(entity_type IN ('person','organization','venture','project','concept','technology','agent','skill','document','other')),
      canonical_name TEXT NOT NULL CHECK(length(canonical_name) BETWEEN 1 AND 200),
      normalized_name TEXT NOT NULL CHECK(length(normalized_name) BETWEEN 1 AND 200),
      description TEXT NOT NULL DEFAULT '' CHECK(length(description) <= 1000),
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      CHECK((organization_id IS NULL AND venture_id IS NULL) OR (organization_id IS NOT NULL AND venture_id IS NOT NULL)),
      UNIQUE(workspace_id,id),
      UNIQUE(organization_id,venture_id,id),
      FOREIGN KEY(organization_id,venture_id) REFERENCES ventures(organization_id,id)
    );
    INSERT INTO knowledge_entities_workspace_migrated
      (id,workspace_id,organization_id,venture_id,entity_type,canonical_name,normalized_name,description,created_by,created_at)
    SELECT id,organization_id,organization_id,venture_id,entity_type,canonical_name,normalized_name,description,created_by,created_at
    FROM knowledge_entities;

    CREATE TABLE knowledge_claims_workspace_migrated (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id),
      organization_id TEXT,
      venture_id TEXT,
      subject_entity_id TEXT NOT NULL,
      predicate TEXT NOT NULL CHECK(length(predicate) BETWEEN 1 AND 120),
      object_entity_id TEXT,
      object_text TEXT,
      request_digest TEXT NOT NULL CHECK(length(request_digest)=64),
      idempotency_key TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      CHECK((organization_id IS NULL AND venture_id IS NULL) OR (organization_id IS NOT NULL AND venture_id IS NOT NULL)),
      CHECK((object_entity_id IS NOT NULL AND object_text IS NULL) OR (object_entity_id IS NULL AND object_text IS NOT NULL)),
      UNIQUE(workspace_id,id),
      UNIQUE(organization_id,venture_id,id),
      FOREIGN KEY(workspace_id,subject_entity_id) REFERENCES knowledge_entities_workspace_migrated(workspace_id,id),
      FOREIGN KEY(workspace_id,object_entity_id) REFERENCES knowledge_entities_workspace_migrated(workspace_id,id),
      FOREIGN KEY(organization_id,venture_id) REFERENCES ventures(organization_id,id)
    );
    INSERT INTO knowledge_claims_workspace_migrated
      (id,workspace_id,organization_id,venture_id,subject_entity_id,predicate,object_entity_id,object_text,request_digest,idempotency_key,created_by,created_at)
    SELECT c.id,c.organization_id,c.organization_id,c.venture_id,c.subject_entity_id,c.predicate,c.object_entity_id,c.object_text,c.request_digest,c.idempotency_key,c.created_by,c.created_at
    FROM knowledge_claims c;

    CREATE TABLE knowledge_evidence_workspace_migrated (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id),
      organization_id TEXT,
      venture_id TEXT,
      claim_id TEXT NOT NULL,
      document_id TEXT NOT NULL REFERENCES knowledge_documents(id),
      chunk_id TEXT NOT NULL REFERENCES knowledge_chunks(id),
      start_offset INTEGER NOT NULL CHECK(start_offset>=0),
      end_offset INTEGER NOT NULL CHECK(end_offset>start_offset),
      excerpt TEXT NOT NULL CHECK(length(excerpt) BETWEEN 1 AND 500),
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(workspace_id,id),
      UNIQUE(organization_id,venture_id,id),
      FOREIGN KEY(workspace_id,claim_id) REFERENCES knowledge_claims_workspace_migrated(workspace_id,id),
      FOREIGN KEY(organization_id,venture_id) REFERENCES ventures(organization_id,id)
    );
    INSERT INTO knowledge_evidence_workspace_migrated
      (id,workspace_id,organization_id,venture_id,claim_id,document_id,chunk_id,start_offset,end_offset,excerpt,created_by,created_at)
    SELECT e.id,e.organization_id,e.organization_id,e.venture_id,e.claim_id,e.document_id,e.chunk_id,e.start_offset,e.end_offset,e.excerpt,e.created_by,e.created_at
    FROM knowledge_evidence e;

    CREATE TABLE knowledge_claim_reviews_workspace_migrated (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id),
      organization_id TEXT,
      venture_id TEXT,
      claim_id TEXT NOT NULL,
      decision TEXT NOT NULL CHECK(decision IN ('accepted','rejected')),
      rationale TEXT NOT NULL CHECK(length(rationale) BETWEEN 1 AND 1000),
      reviewed_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY(workspace_id,claim_id) REFERENCES knowledge_claims_workspace_migrated(workspace_id,id),
      FOREIGN KEY(organization_id,venture_id) REFERENCES ventures(organization_id,id)
    );
    INSERT INTO knowledge_claim_reviews_workspace_migrated
      (id,workspace_id,organization_id,venture_id,claim_id,decision,rationale,reviewed_by,created_at)
    SELECT r.id,r.organization_id,r.organization_id,r.venture_id,r.claim_id,r.decision,r.rationale,r.reviewed_by,r.created_at
    FROM knowledge_claim_reviews r;

    DROP TABLE knowledge_evidence;
    DROP TABLE knowledge_claim_reviews;
    DROP TABLE knowledge_claims;
    DROP TABLE knowledge_entities;
    ALTER TABLE knowledge_entities_workspace_migrated RENAME TO knowledge_entities;
    ALTER TABLE knowledge_claims_workspace_migrated RENAME TO knowledge_claims;
    ALTER TABLE knowledge_evidence_workspace_migrated RENAME TO knowledge_evidence;
    ALTER TABLE knowledge_claim_reviews_workspace_migrated RENAME TO knowledge_claim_reviews;

    CREATE UNIQUE INDEX knowledge_entities_venture_name_idx
      ON knowledge_entities(organization_id,venture_id,entity_type,normalized_name) WHERE organization_id IS NOT NULL;
    CREATE UNIQUE INDEX knowledge_entities_workspace_name_idx
      ON knowledge_entities(workspace_id,entity_type,normalized_name) WHERE organization_id IS NULL;
    CREATE UNIQUE INDEX knowledge_claims_venture_idempotency_idx
      ON knowledge_claims(organization_id,venture_id,idempotency_key) WHERE organization_id IS NOT NULL;
    CREATE UNIQUE INDEX knowledge_claims_workspace_idempotency_idx
      ON knowledge_claims(workspace_id,idempotency_key) WHERE organization_id IS NULL;
    CREATE INDEX knowledge_claims_scope_created_idx ON knowledge_claims(organization_id,venture_id,created_at DESC);
    CREATE INDEX knowledge_claims_workspace_created_idx ON knowledge_claims(workspace_id,created_at DESC);
    CREATE INDEX knowledge_evidence_claim_idx ON knowledge_evidence(workspace_id,claim_id);
    CREATE INDEX knowledge_claim_reviews_latest_idx ON knowledge_claim_reviews(workspace_id,claim_id,created_at DESC,id DESC);

    CREATE TRIGGER knowledge_entities_scope_insert
      BEFORE INSERT ON knowledge_entities
      WHEN (NEW.organization_id IS NULL AND (NEW.venture_id IS NOT NULL OR NOT EXISTS (
          SELECT 1 FROM workspaces w WHERE w.id=NEW.workspace_id AND w.kind='personal'
        )))
        OR (NEW.organization_id IS NOT NULL AND NOT EXISTS (
          SELECT 1 FROM workspaces w WHERE w.id=NEW.workspace_id AND w.organization_id=NEW.organization_id AND w.kind='organization'
        ))
      BEGIN SELECT RAISE(ABORT,'knowledge entity workspace context is invalid'); END;
    CREATE TRIGGER knowledge_claims_scope_insert
      BEFORE INSERT ON knowledge_claims
      WHEN NOT EXISTS (
        SELECT 1 FROM knowledge_entities s
        WHERE s.id=NEW.subject_entity_id AND s.workspace_id=NEW.workspace_id
          AND s.organization_id IS NEW.organization_id AND s.venture_id IS NEW.venture_id
      ) OR (NEW.object_entity_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM knowledge_entities o
        WHERE o.id=NEW.object_entity_id AND o.workspace_id=NEW.workspace_id
          AND o.organization_id IS NEW.organization_id AND o.venture_id IS NEW.venture_id
      ))
      BEGIN SELECT RAISE(ABORT,'knowledge claim entities must share its workspace and context'); END;
    CREATE TRIGGER knowledge_evidence_scope_insert
      BEFORE INSERT ON knowledge_evidence
      WHEN NOT EXISTS (
        SELECT 1 FROM knowledge_chunks c JOIN knowledge_documents d ON d.id=c.document_id
        WHERE c.id=NEW.chunk_id AND c.document_id=NEW.document_id
          AND d.workspace_id=NEW.workspace_id
          AND d.organization_id IS NEW.organization_id AND d.venture_id IS NEW.venture_id
      ) OR NOT EXISTS (
        SELECT 1 FROM knowledge_claims cl
        WHERE cl.id=NEW.claim_id AND cl.workspace_id=NEW.workspace_id
          AND cl.organization_id IS NEW.organization_id AND cl.venture_id IS NEW.venture_id
      )
      BEGIN SELECT RAISE(ABORT,'knowledge evidence must reference a chunk and claim in the same workspace'); END;
    CREATE TRIGGER knowledge_claim_reviews_scope_insert
      BEFORE INSERT ON knowledge_claim_reviews
      WHEN NOT EXISTS (
        SELECT 1 FROM knowledge_claims cl
        WHERE cl.id=NEW.claim_id AND cl.workspace_id=NEW.workspace_id
          AND cl.organization_id IS NEW.organization_id AND cl.venture_id IS NEW.venture_id
      )
      BEGIN SELECT RAISE(ABORT,'knowledge claim review must match its claim workspace'); END;

    CREATE TRIGGER knowledge_entities_no_update BEFORE UPDATE ON knowledge_entities
      BEGIN SELECT RAISE(ABORT,'knowledge entities are immutable'); END;
    CREATE TRIGGER knowledge_entities_no_delete BEFORE DELETE ON knowledge_entities
      BEGIN SELECT RAISE(ABORT,'knowledge entities are retained'); END;
    CREATE TRIGGER knowledge_claims_no_update BEFORE UPDATE ON knowledge_claims
      BEGIN SELECT RAISE(ABORT,'knowledge claims are immutable'); END;
    CREATE TRIGGER knowledge_claims_no_delete BEFORE DELETE ON knowledge_claims
      BEGIN SELECT RAISE(ABORT,'knowledge claims are retained'); END;
    CREATE TRIGGER knowledge_evidence_no_update BEFORE UPDATE ON knowledge_evidence
      BEGIN SELECT RAISE(ABORT,'knowledge evidence is immutable'); END;
    CREATE TRIGGER knowledge_evidence_no_delete BEFORE DELETE ON knowledge_evidence
      BEGIN SELECT RAISE(ABORT,'knowledge evidence is retained'); END;
    CREATE TRIGGER knowledge_claim_reviews_no_update BEFORE UPDATE ON knowledge_claim_reviews
      BEGIN SELECT RAISE(ABORT,'knowledge claim reviews are immutable'); END;
    CREATE TRIGGER knowledge_claim_reviews_no_delete BEFORE DELETE ON knowledge_claim_reviews
      BEGIN SELECT RAISE(ABORT,'knowledge claim reviews are retained'); END;
  `);
  const violations = db.pragma("foreign_key_check") as unknown[];
  if (violations.length > 0) throw new Error("Knowledge graph workspace migration produced invalid references.");
}

function mapEntity(row: Row): WorkspaceKnowledgeEntityRecord {
  return workspaceKnowledgeEntityRecordSchema.parse({
    id: String(row.id), workspaceId: String(row.workspace_id), entityType: String(row.entity_type),
    canonicalName: String(row.canonical_name), normalizedName: String(row.normalized_name),
    description: String(row.description), createdBy: String(row.created_by), createdAt: String(row.created_at)
  });
}

function mapClaim(db: Database.Database, row: Row): WorkspaceKnowledgeClaimRecord {
  const evidence = db.prepare(`
    SELECT e.id,e.document_id,e.chunk_id,e.start_offset,e.end_offset,e.excerpt,e.created_at,
      d.source_id,d.title AS document_title,d.media_type,
      s.title AS source_title,s.source_type,s.origin AS source_origin,s.owner AS source_owner,
      s.license AS source_license,s.usage_constraints AS source_usage_constraints,s.original_uri AS source_original_uri
    FROM knowledge_evidence e
    JOIN knowledge_documents d ON d.id=e.document_id
    JOIN knowledge_sources s ON s.id=d.source_id
    WHERE e.workspace_id=? AND e.claim_id=? ORDER BY e.created_at,e.id
  `).all(String(row.workspace_id),String(row.id)) as Row[];
  const reviews = db.prepare(`
    SELECT id,decision,rationale,reviewed_by,created_at FROM knowledge_claim_reviews
    WHERE workspace_id=? AND claim_id=? ORDER BY created_at DESC,id DESC LIMIT 100
  `).all(String(row.workspace_id),String(row.id)) as Row[];
  const latest = reviews[0];
  return workspaceKnowledgeClaimRecordSchema.parse({
    id: String(row.id), workspaceId: String(row.workspace_id),
    subjectEntityId: String(row.subject_entity_id), predicate: String(row.predicate),
    ...(row.object_entity_id == null ? {} : { objectEntityId: String(row.object_entity_id) }),
    ...(row.object_text == null ? {} : { objectText: String(row.object_text) }),
    status: latest ? String(latest.decision) : "proposed",
    evidenceCount: evidence.length,
    evidence: evidence.map(item => ({
      id:String(item.id),sourceId:String(item.source_id),documentId:String(item.document_id),chunkId:String(item.chunk_id),
      sourceTitle:String(item.source_title),documentTitle:String(item.document_title),sourceType:String(item.source_type),
      sourceOrigin:String(item.source_origin),...(item.source_owner == null ? {} : {sourceOwner:String(item.source_owner)}),
      sourceLicense:String(item.source_license),sourceUsageConstraints:String(item.source_usage_constraints),
      ...(item.source_original_uri == null ? {} : {sourceOriginalUri:String(item.source_original_uri)}),
      mediaType:String(item.media_type),startOffset:Number(item.start_offset),endOffset:Number(item.end_offset),
      excerpt:String(item.excerpt),createdAt:String(item.created_at)
    })),
    reviews:[...reviews].reverse().map(item => ({
      id:String(item.id),decision:String(item.decision),rationale:String(item.rationale),
      reviewedBy:String(item.reviewed_by),createdAt:String(item.created_at)
    })),
    createdBy:String(row.created_by),createdAt:String(row.created_at),
    ...(latest ? {reviewedBy:String(latest.reviewed_by),reviewedAt:String(latest.created_at),reviewRationale:String(latest.rationale)} : {})
  });
}

export function createWorkspaceKnowledgeEntity(db: Database.Database, input: unknown, actorId: string): WorkspaceKnowledgeEntityRecord {
  const parsed = workspaceKnowledgeEntityCreateCommandSchema.parse(input);
  const normalizedName = normalizeName(parsed.canonicalName);
  const existing = db.prepare(`
    SELECT * FROM knowledge_entities WHERE workspace_id=? AND organization_id IS NULL
      AND entity_type=? AND normalized_name=?
  `).get(parsed.workspaceId,parsed.entityType,normalizedName) as Row | undefined;
  if (existing) {
    if (String(existing.description) !== parsed.description) {
      throw new WorkspaceKnowledgeGraphError("KNOWLEDGE_ENTITY_CONFLICT","An entity with this normalized name already exists with different details.");
    }
    return mapEntity(existing);
  }
  const record = {
    id:randomUUID(),workspace_id:parsed.workspaceId,organization_id:null,venture_id:null,
    entity_type:parsed.entityType,canonical_name:parsed.canonicalName,normalized_name:normalizedName,
    description:parsed.description,created_by:actorId,created_at:new Date().toISOString()
  };
  db.prepare(`
    INSERT INTO knowledge_entities(id,workspace_id,organization_id,venture_id,entity_type,canonical_name,normalized_name,description,created_by,created_at)
    VALUES(@id,@workspace_id,NULL,NULL,@entity_type,@canonical_name,@normalized_name,@description,@created_by,@created_at)
  `).run(record);
  return mapEntity(record);
}

export function listWorkspaceKnowledgeEntities(db: Database.Database, input: unknown): WorkspaceKnowledgeEntityRecord[] {
  const parsed = workspaceKnowledgeEntityListCommandSchema.parse(input);
  const rows = db.prepare(`
    SELECT * FROM knowledge_entities WHERE workspace_id=? AND organization_id IS NULL
    ORDER BY created_at DESC,id DESC LIMIT ?
  `).all(parsed.workspaceId,parsed.limit) as Row[];
  return rows.map(mapEntity);
}

export function createWorkspaceKnowledgeClaim(
  db: Database.Database,input: unknown,actorId: string
): { claim: WorkspaceKnowledgeClaimRecord; replayed: boolean } {
  const parsed = workspaceKnowledgeClaimCreateCommandSchema.parse(input);
  const requestDigest = digest(parsed);
  const existing = db.prepare(`
    SELECT c.*,(SELECT COUNT(*) FROM knowledge_evidence e WHERE e.workspace_id=c.workspace_id AND e.claim_id=c.id) AS evidence_count
    FROM knowledge_claims c WHERE c.workspace_id=? AND c.organization_id IS NULL AND c.idempotency_key=?
  `).get(parsed.workspaceId,parsed.idempotencyKey) as Row | undefined;
  if (existing) {
    if (String(existing.request_digest)!==requestDigest || String(existing.created_by)!==actorId) {
      throw new WorkspaceKnowledgeGraphError("IDEMPOTENCY_CONFLICT","This claim ingestion key was already used with different claim or evidence data.");
    }
    return {claim:mapClaim(db,existing),replayed:true};
  }
  const subject=db.prepare("SELECT id FROM knowledge_entities WHERE id=? AND workspace_id=? AND organization_id IS NULL")
    .get(parsed.subjectEntityId,parsed.workspaceId);
  if (!subject) throw new WorkspaceKnowledgeGraphError("KNOWLEDGE_ENTITY_NOT_FOUND","The subject entity does not exist in this personal workspace.");
  if (parsed.object.type==="entity") {
    const object=db.prepare("SELECT id FROM knowledge_entities WHERE id=? AND workspace_id=? AND organization_id IS NULL")
      .get(parsed.object.entityId,parsed.workspaceId);
    if (!object) throw new WorkspaceKnowledgeGraphError("KNOWLEDGE_ENTITY_NOT_FOUND","The object entity does not exist in this personal workspace.");
  }
  for (const item of parsed.evidence) {
    const chunk=db.prepare(`
      SELECT c.content,c.document_id,c.start_offset,c.end_offset,d.workspace_id,d.organization_id
      FROM knowledge_chunks c JOIN knowledge_documents d ON d.id=c.document_id WHERE c.id=?
    `).get(item.chunkId) as Row | undefined;
    if (!chunk || String(chunk.document_id)!==item.documentId || String(chunk.workspace_id)!==parsed.workspaceId || chunk.organization_id!=null) {
      throw new WorkspaceKnowledgeGraphError("KNOWLEDGE_EVIDENCE_NOT_FOUND","Evidence must reference a chunk in this personal workspace.");
    }
    const content=String(chunk.content);
    const localStart=item.startOffset-Number(chunk.start_offset);
    const localEnd=item.endOffset-Number(chunk.start_offset);
    if (localStart<0 || localEnd>content.length || item.endOffset>Number(chunk.end_offset) || content.slice(localStart,localEnd)!==item.excerpt) {
      throw new WorkspaceKnowledgeGraphError("KNOWLEDGE_EVIDENCE_MISMATCH","Evidence excerpt must exactly match the cited source chunk offsets.");
    }
  }
  const now=new Date().toISOString(),claimId=randomUUID();
  db.prepare(`
    INSERT INTO knowledge_claims(id,workspace_id,organization_id,venture_id,subject_entity_id,predicate,object_entity_id,object_text,request_digest,idempotency_key,created_by,created_at)
    VALUES(?,?,NULL,NULL,?,?,?,?,?,?,?,?)
  `).run(claimId,parsed.workspaceId,parsed.subjectEntityId,parsed.predicate,
    parsed.object.type==="entity"?parsed.object.entityId:null,parsed.object.type==="text"?parsed.object.text:null,
    requestDigest,parsed.idempotencyKey,actorId,now);
  const insert=db.prepare(`
    INSERT INTO knowledge_evidence(id,workspace_id,organization_id,venture_id,claim_id,document_id,chunk_id,start_offset,end_offset,excerpt,created_by,created_at)
    VALUES(?,?,NULL,NULL,?,?,?,?,?,?,?,?)
  `);
  for (const item of parsed.evidence) insert.run(randomUUID(),parsed.workspaceId,claimId,item.documentId,item.chunkId,item.startOffset,item.endOffset,item.excerpt,actorId,now);
  const row=db.prepare("SELECT * FROM knowledge_claims WHERE workspace_id=? AND id=?").get(parsed.workspaceId,claimId) as Row;
  return {claim:mapClaim(db,row),replayed:false};
}

export function reviewWorkspaceKnowledgeClaim(db: Database.Database,input: unknown,actorId: string): WorkspaceKnowledgeClaimRecord {
  const parsed=workspaceKnowledgeClaimReviewCommandSchema.parse(input);
  const claim=db.prepare(`
    SELECT c.*,(SELECT COUNT(*) FROM knowledge_evidence e WHERE e.workspace_id=c.workspace_id AND e.claim_id=c.id) AS evidence_count
    FROM knowledge_claims c WHERE c.id=? AND c.workspace_id=? AND c.organization_id IS NULL
  `).get(parsed.claimId,parsed.workspaceId) as Row | undefined;
  if (!claim) throw new WorkspaceKnowledgeGraphError("KNOWLEDGE_CLAIM_NOT_FOUND","The knowledge claim does not exist in this personal workspace.");
  if (Number(claim.evidence_count)<1) throw new WorkspaceKnowledgeGraphError("KNOWLEDGE_EVIDENCE_REQUIRED","A claim cannot be reviewed without source evidence.");
  db.prepare(`
    INSERT INTO knowledge_claim_reviews(id,workspace_id,organization_id,venture_id,claim_id,decision,rationale,reviewed_by,created_at)
    VALUES(?,?,NULL,NULL,?,?,?,?,?)
  `).run(randomUUID(),parsed.workspaceId,parsed.claimId,parsed.decision,parsed.rationale,actorId,new Date().toISOString());
  const updated=db.prepare("SELECT * FROM knowledge_claims WHERE workspace_id=? AND id=?").get(parsed.workspaceId,parsed.claimId) as Row;
  return mapClaim(db,updated);
}

export function listWorkspaceKnowledgeClaims(db: Database.Database,input: unknown): WorkspaceKnowledgeClaimRecord[] {
  const parsed=workspaceKnowledgeClaimListCommandSchema.parse(input);
  const rows=db.prepare(`
    SELECT c.* FROM knowledge_claims c WHERE c.workspace_id=? AND c.organization_id IS NULL
    ORDER BY c.created_at DESC,c.id DESC LIMIT ?
  `).all(parsed.workspaceId,parsed.limit) as Row[];
  return rows.map(row=>mapClaim(db,row));
}

export function getWorkspaceKnowledgeGraph(db: Database.Database,input: unknown) {
  const parsed=workspaceKnowledgeGraphQueryCommandSchema.parse(input);
  const edges=db.prepare(`
    SELECT c.id,c.subject_entity_id,c.object_entity_id,c.predicate,COUNT(e.id) AS evidence_count,r.created_at AS reviewed_at
    FROM knowledge_claims c
    JOIN knowledge_claim_reviews r ON r.workspace_id=c.workspace_id AND r.claim_id=c.id AND r.decision='accepted'
    JOIN knowledge_evidence e ON e.workspace_id=c.workspace_id AND e.claim_id=c.id
    WHERE c.workspace_id=? AND c.organization_id IS NULL AND c.object_entity_id IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM knowledge_claim_reviews newer
        WHERE newer.workspace_id=c.workspace_id AND newer.claim_id=c.id
          AND (newer.created_at>r.created_at OR (newer.created_at=r.created_at AND newer.id>r.id))
      )
    GROUP BY c.id ORDER BY r.created_at DESC,c.id DESC LIMIT ?
  `).all(parsed.workspaceId,parsed.limit) as Row[];
  const nodeIds=[...new Set(edges.flatMap(edge=>[String(edge.subject_entity_id),String(edge.object_entity_id)]))];
  const nodes=nodeIds.length?db.prepare(`
    SELECT id,entity_type,canonical_name,description FROM knowledge_entities
    WHERE workspace_id=? AND organization_id IS NULL AND id IN (${nodeIds.map(()=>"?").join(",")})
  `).all(parsed.workspaceId,...nodeIds) as Row[]:[];
  return knowledgeGraphResultSchema.parse({
    nodes:nodes.map(row=>knowledgeGraphNodeSchema.parse({
      id:String(row.id),entityType:String(row.entity_type),canonicalName:String(row.canonical_name),description:String(row.description)
    })),
    edges:edges.map(row=>knowledgeGraphEdgeSchema.parse({
      id:String(row.id),sourceEntityId:String(row.subject_entity_id),targetEntityId:String(row.object_entity_id),
      predicate:String(row.predicate),evidenceCount:Number(row.evidence_count),reviewedAt:String(row.reviewed_at)
    }))
  });
}
