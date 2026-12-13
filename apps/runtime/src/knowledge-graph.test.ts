import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { createKnowledgeDocument, initializeKnowledgeStore } from "./knowledge-store.js";
import { initializeKnowledgeSearch } from "./knowledge-search.js";
import { migrateKnowledgeToWorkspaceContext, createWorkspaceKnowledgeDocument } from "./workspace-knowledge-store.js";
import { migrateKnowledgeGraphToWorkspaceContext, createWorkspaceKnowledgeClaim, createWorkspaceKnowledgeEntity, getWorkspaceKnowledgeGraph, listWorkspaceKnowledgeClaims, listWorkspaceKnowledgeEntities, reviewWorkspaceKnowledgeClaim } from "./workspace-knowledge-graph-store.js";
import { buildPersonalWorkspaceKnowledgeContext } from "./workspace-knowledge-context.js";
import {
  createKnowledgeClaim,
  createKnowledgeEntity,
  getKnowledgeGraph,
  initializeKnowledgeGraph,
  listKnowledgeClaims,
  listKnowledgeEntities,
  reviewKnowledgeClaim
} from "./knowledge-graph.js";

const scope = { organizationId: "founder", ventureId: "sandbox" };
const acquiredAt = "2026-12-07T00:00:00.000Z";

function setup(migrateGraph = true) {
  const db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  db.exec(`
    CREATE TABLE workspaces (id TEXT PRIMARY KEY, organization_id TEXT, kind TEXT NOT NULL);
    INSERT INTO workspaces(id, organization_id, kind) VALUES ('founder', 'founder', 'organization');
    INSERT INTO workspaces(id, organization_id, kind) VALUES ('personal-founder', NULL, 'personal');
    CREATE TABLE ventures (organization_id TEXT NOT NULL, id TEXT NOT NULL, PRIMARY KEY (organization_id, id));
    INSERT INTO ventures(organization_id, id) VALUES ('founder', 'sandbox');
    INSERT INTO ventures(organization_id, id) VALUES ('founder', 'private');
  `);
  initializeKnowledgeStore(db);
  initializeKnowledgeGraph(db);
  migrateKnowledgeToWorkspaceContext(db);
  initializeKnowledgeSearch(db);
  if (migrateGraph) migrateKnowledgeGraphToWorkspaceContext(db);
  return db;
}

function addEvidenceDocument(db: Database.Database, ventureId = scope.ventureId) {
  return createKnowledgeDocument(db, {
    scope: { organizationId: scope.organizationId, ventureId },
    source: {
      title: "SIDON product notes", type: "internal_artifact", origin: "internal",
      owner: "Founder", license: "original",
      usageConstraints: "Private to this venture.", acquiredAt
    },
    document: { title: "SIDON overview", mediaType: "text/markdown" },
    content: "SIDON is a founder-first AI operating environment.",
    idempotencyKey: randomUUID()
  }, "founder");
}

function evidence(document: ReturnType<typeof addEvidenceDocument>, excerpt: string) {
  const chunk = document.chunks[0]!;
  const startOffset = chunk.content.indexOf(excerpt);
  return {
    documentId: document.document.id,
    chunkId: chunk.id,
    startOffset: chunk.startOffset + startOffset,
    endOffset: chunk.startOffset + startOffset + excerpt.length,
    excerpt
  };
}

test("entities are normalized, venture-scoped and idempotently reused by canonical name", () => {
  const db = setup();
  try {
    const first = createKnowledgeEntity(db, { scope, entityType: "project", canonicalName: " SIDON ", description: "AI operating environment" }, "founder");
    const duplicate = createKnowledgeEntity(db, { scope, entityType: "project", canonicalName: "sidon", description: "AI operating environment" }, "founder");
    assert.equal(first.id, duplicate.id);
    assert.equal(first.normalizedName, "sidon");
    assert.equal(listKnowledgeEntities(db, { scope, limit: 20 }).length, 1);
    assert.equal(listKnowledgeEntities(db, { scope: { organizationId: "founder", ventureId: "private" }, limit: 20 }).length, 0);
  } finally { db.close(); }
});

test("claims require exact source evidence and remain proposed until human review", () => {
  const db = setup();
  try {
    const source = addEvidenceDocument(db);
    const sidon = createKnowledgeEntity(db, { scope, entityType: "project", canonicalName: "SIDON" }, "founder");
    const category = createKnowledgeEntity(db, { scope, entityType: "concept", canonicalName: "Founder-first AI operating environment" }, "founder");
    const excerpt = "SIDON is a founder-first AI operating environment.";
    const payload = {
      scope,
      subjectEntityId: sidon.id,
      predicate: "is described as",
      object: { type: "entity", entityId: category.id },
      evidence: [evidence(source, excerpt)],
      idempotencyKey: randomUUID()
    };
    const created = createKnowledgeClaim(db, payload, "founder");
    assert.equal(created.claim.status, "proposed");
    assert.equal(created.claim.evidenceCount, 1);
    assert.equal(getKnowledgeGraph(db, { scope, limit: 50 }).edges.length, 0);

    const accepted = reviewKnowledgeClaim(db, { scope, claimId: created.claim.id, decision: "accepted", rationale: "The cited source directly supports this relationship." }, "founder");
    assert.equal(accepted.status, "accepted");
    const graph = getKnowledgeGraph(db, { scope, limit: 50 });
    assert.equal(graph.nodes.length, 2);
    assert.equal(graph.edges.length, 1);
    assert.equal(graph.edges[0]?.evidenceCount, 1);

    const rejected = reviewKnowledgeClaim(db, { scope, claimId: created.claim.id, decision: "rejected", rationale: "Superseded by a later review." }, "founder");
    assert.equal(rejected.status, "rejected");
    assert.equal(getKnowledgeGraph(db, { scope, limit: 50 }).edges.length, 0);
  } finally { db.close(); }
});

test("claim ingestion is idempotent and refuses mismatched evidence offsets", () => {
  const db = setup();
  try {
    const source = addEvidenceDocument(db);
    const entity = createKnowledgeEntity(db, { scope, entityType: "project", canonicalName: "SIDON" }, "founder");
    const excerpt = "SIDON is a founder-first AI operating environment.";
    const payload = {
      scope, subjectEntityId: entity.id, predicate: "description",
      object: { type: "text", text: "Founder-first AI operating environment" },
      evidence: [evidence(source, excerpt)], idempotencyKey: randomUUID()
    };
    const first = createKnowledgeClaim(db, payload, "founder");
    const replay = createKnowledgeClaim(db, payload, "founder");
    assert.equal(first.claim.id, replay.claim.id);
    assert.equal(replay.replayed, true);
    assert.equal(listKnowledgeClaims(db, { scope, limit: 20 }).length, 1);
    assert.throws(() => createKnowledgeClaim(db, {
      ...payload,
      idempotencyKey: randomUUID(),
      evidence: [{ ...payload.evidence[0], excerpt: "X".repeat(excerpt.length) }]
    }, "founder"), /Evidence excerpt must exactly match/);
  } finally { db.close(); }
});

test("claims cannot connect entities or evidence across venture boundaries", () => {
  const db = setup();
  try {
    const source = addEvidenceDocument(db);
    const subject = createKnowledgeEntity(db, { scope, entityType: "project", canonicalName: "SIDON" }, "founder");
    const privateScope = { organizationId: "founder", ventureId: "private" };
    const privateEntity = createKnowledgeEntity(db, { scope: privateScope, entityType: "concept", canonicalName: "Private concept" }, "founder");
    const payload = {
      scope, subjectEntityId: subject.id, predicate: "references",
      object: { type: "entity", entityId: privateEntity.id },
      evidence: [evidence(source, "SIDON is a founder-first AI operating environment.")],
      idempotencyKey: randomUUID()
    };
    assert.throws(() => createKnowledgeClaim(db, payload, "founder"), /object entity does not exist in this venture/);
    assert.throws(() => reviewKnowledgeClaim(db, {
      scope: privateScope, claimId: randomUUID(), decision: "accepted", rationale: "Wrong venture"
    }, "founder"), /does not exist/);
  } finally { db.close(); }
});

test("knowledge entities, claims, evidence and review history are append-only", () => {
  const db = setup();
  try {
    const source = addEvidenceDocument(db);
    const entity = createKnowledgeEntity(db, { scope, entityType: "project", canonicalName: "SIDON" }, "founder");
    const created = createKnowledgeClaim(db, {
      scope, subjectEntityId: entity.id, predicate: "has note",
      object: { type: "text", text: "Local and free model policy" },
      evidence: [evidence(source, "SIDON is a founder-first AI operating environment.")],
      idempotencyKey: randomUUID()
    }, "founder");
    reviewKnowledgeClaim(db, { scope, claimId: created.claim.id, decision: "accepted", rationale: "Evidence checked." }, "founder");
    assert.throws(() => db.prepare("UPDATE knowledge_entities SET canonical_name='Changed' WHERE id=?").run(entity.id), /immutable/);
    assert.throws(() => db.prepare("DELETE FROM knowledge_claims WHERE id=?").run(created.claim.id), /retained/);
    assert.throws(() => db.prepare("UPDATE knowledge_evidence SET excerpt='Changed' WHERE claim_id=?").run(created.claim.id), /immutable/);
    assert.throws(() => db.prepare("DELETE FROM knowledge_claim_reviews WHERE claim_id=?").run(created.claim.id), /retained/);
  } finally { db.close(); }
});

test("personal workspace graph uses same-workspace entities, exact evidence, idempotency and human review", () => {
  const db = setup();
  try {
    const source = createWorkspaceKnowledgeDocument(db, {
      workspaceId: "personal-founder",
      source: { title: "Personal SIDON notes", type: "internal_artifact", origin: "internal", license: "original", usageConstraints: "Private to this personal workspace.", acquiredAt },
      document: { title: "SIDON overview", mediaType: "text/markdown" },
      content: "SIDON connects personal knowledge through evidence-backed relationships.",
      idempotencyKey: randomUUID()
    }, "founder");
    const sidon = createWorkspaceKnowledgeEntity(db, { workspaceId: "personal-founder", entityType: "project", canonicalName: "SIDON" }, "founder");
    const concept = createWorkspaceKnowledgeEntity(db, { workspaceId: "personal-founder", entityType: "concept", canonicalName: "Evidence-backed knowledge" }, "founder");
    const duplicate = createWorkspaceKnowledgeEntity(db, { workspaceId: "personal-founder", entityType: "project", canonicalName: " sidon " }, "founder");
    assert.equal(duplicate.id, sidon.id);
    assert.equal(listWorkspaceKnowledgeEntities(db, { workspaceId: "personal-founder" }).length, 2);
    const excerpt = "SIDON connects personal knowledge through evidence-backed relationships.";
    const chunk = source.chunks[0]!;
    const startOffset = chunk.content.indexOf(excerpt);
    const payload = {
      workspaceId: "personal-founder", subjectEntityId: sidon.id, predicate: "connects through",
      object: { type: "entity" as const, entityId: concept.id },
      evidence: [{ documentId: source.document.id, chunkId: chunk.id, startOffset: chunk.startOffset + startOffset, endOffset: chunk.startOffset + startOffset + excerpt.length, excerpt }],
      idempotencyKey: randomUUID()
    };
    const created = createWorkspaceKnowledgeClaim(db, payload, "founder");
    const replay = createWorkspaceKnowledgeClaim(db, payload, "founder");
    assert.equal(replay.replayed, true);
    assert.equal(replay.claim.id, created.claim.id);
    assert.equal(created.claim.status, "proposed");
    assert.equal(getWorkspaceKnowledgeGraph(db, { workspaceId: "personal-founder" }).edges.length, 0);
    const accepted = reviewWorkspaceKnowledgeClaim(db, { workspaceId: "personal-founder", claimId: created.claim.id, decision: "accepted", rationale: "The source passage directly supports this relationship." }, "founder");
    assert.equal(accepted.status, "accepted");
    assert.equal(getWorkspaceKnowledgeGraph(db, { workspaceId: "personal-founder" }).edges.length, 1);
    assert.equal(listWorkspaceKnowledgeClaims(db, { workspaceId: "personal-founder" }).length, 1);
    const assistantContext = buildPersonalWorkspaceKnowledgeContext(db, "personal-founder", "How does SIDON connect personal knowledge?");
    assert.match(assistantContext, /\[K1\]/);
    assert.match(assistantContext, /\[G1\]/);
    assert.match(assistantContext, /evidence-backed relationships/);
    reviewWorkspaceKnowledgeClaim(db, { workspaceId: "personal-founder", claimId: created.claim.id, decision: "rejected", rationale: "A later review supersedes the earlier acceptance." }, "founder");
    assert.equal(getWorkspaceKnowledgeGraph(db, { workspaceId: "personal-founder" }).edges.length, 0);
    const rejectedContext = buildPersonalWorkspaceKnowledgeContext(db, "personal-founder", "How does SIDON connect personal knowledge?");
    assert.doesNotMatch(rejectedContext, /\\[G1\\]/);
    const ventureEntity = createKnowledgeEntity(db, { scope, entityType: "project", canonicalName: "Venture-only entity" }, "founder");
    assert.throws(() => createWorkspaceKnowledgeClaim(db, { ...payload, idempotencyKey: randomUUID(), subjectEntityId: ventureEntity.id }, "founder"), /subject entity does not exist in this personal workspace/);
    assert.throws(() => createWorkspaceKnowledgeClaim(db, { ...payload, idempotencyKey: randomUUID(), evidence: [{ ...payload.evidence[0]!, excerpt: "X".repeat(excerpt.length) }] }, "founder"), /Evidence excerpt must exactly match/);
    assert.equal(listWorkspaceKnowledgeEntities(db, { workspaceId: "personal-founder" }).length, 2);
    assert.equal(listWorkspaceKnowledgeEntities(db, { workspaceId: "founder" }).length, 0);
  } finally { db.close(); }
});

test("workspace graph migration preserves existing venture entities, claims, evidence and reviews", () => {
  const db = setup(false);
  try {
    const document = addEvidenceDocument(db);
    const excerpt = "SIDON is a founder-first AI operating environment.";
    const chunk = document.chunks[0]!;
    const start = chunk.content.indexOf(excerpt);
    const subjectId = randomUUID();
    const objectId = randomUUID();
    const claimId = randomUUID();
    const evidenceId = randomUUID();
    const reviewId = randomUUID();
    const now = "2026-12-13T00:00:00.000Z";
    const insertEntity = db.prepare("INSERT INTO knowledge_entities(id,organization_id,venture_id,entity_type,canonical_name,normalized_name,description,created_by,created_at) VALUES(?,?,?,?,?,?,?,?,?)");
    insertEntity.run(subjectId, scope.organizationId, scope.ventureId, "project", "SIDON", "sidon", "", "founder", now);
    insertEntity.run(objectId, scope.organizationId, scope.ventureId, "concept", "AI environment", "ai environment", "", "founder", now);
    db.prepare("INSERT INTO knowledge_claims(id,organization_id,venture_id,subject_entity_id,predicate,object_entity_id,object_text,request_digest,idempotency_key,created_by,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)")
      .run(claimId, scope.organizationId, scope.ventureId, subjectId, "described as", objectId, null, "a".repeat(64), randomUUID(), "founder", now);
    db.prepare("INSERT INTO knowledge_evidence(id,organization_id,venture_id,claim_id,document_id,chunk_id,start_offset,end_offset,excerpt,created_by,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)")
      .run(evidenceId, scope.organizationId, scope.ventureId, claimId, document.document.id, chunk.id, chunk.startOffset + start, chunk.startOffset + start + excerpt.length, excerpt, "founder", now);
    db.prepare("INSERT INTO knowledge_claim_reviews(id,organization_id,venture_id,claim_id,decision,rationale,reviewed_by,created_at) VALUES(?,?,?,?,?,?,?,?)")
      .run(reviewId, scope.organizationId, scope.ventureId, claimId, "accepted", "Preserved review", "founder", now);
    migrateKnowledgeGraphToWorkspaceContext(db);
    const migrated = db.prepare("SELECT workspace_id,organization_id,venture_id FROM knowledge_claims WHERE id=?").get(claimId) as Record<string, unknown>;
    assert.equal(migrated.workspace_id, scope.organizationId);
    assert.equal(migrated.organization_id, scope.organizationId);
    assert.equal(migrated.venture_id, scope.ventureId);
    assert.equal(db.prepare("SELECT id FROM knowledge_evidence WHERE id=?").get(evidenceId) !== undefined, true);
    assert.equal(db.prepare("SELECT id FROM knowledge_claim_reviews WHERE id=?").get(reviewId) !== undefined, true);
    assert.equal(getKnowledgeGraph(db, { scope, limit: 20 }).edges[0]?.id, claimId);
  } finally { db.close(); }
});
