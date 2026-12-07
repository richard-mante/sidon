import { createHash, randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import {
  procedureDefinitionSchema,
  procedureReviewSchema,
  type ProcedureDefinition,
  type ProcedureLifecycle
} from "@sidon/contracts";
import { evaluateProcedureTransition, type ProcedureGuards } from "@sidon/domain";
import type { OperationRisk } from "@sidon/contracts";

type Row = Record<string, unknown>;

export class ProcedureRegistryError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "ProcedureRegistryError";
  }
}

export type RegisteredProcedure = {
  definition: ProcedureDefinition;
  currentLifecycle: ProcedureLifecycle;
};

export function initializeProcedureRegistry(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS procedure_versions (
      organization_id TEXT NOT NULL,
      procedure_id TEXT NOT NULL,
      version TEXT NOT NULL,
      definition_json TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY(organization_id, procedure_id, version)
    );
    CREATE TRIGGER IF NOT EXISTS procedure_versions_scope_insert
      BEFORE INSERT ON procedure_versions
      WHEN NOT EXISTS (
        SELECT 1 FROM organizations WHERE id = NEW.organization_id AND status = 'active'
      ) BEGIN
        SELECT RAISE(ABORT, 'procedure organization must exist and be active');
      END;
    CREATE TRIGGER IF NOT EXISTS procedure_versions_scope_update
      BEFORE UPDATE OF organization_id ON procedure_versions
      WHEN NOT EXISTS (
        SELECT 1 FROM organizations WHERE id = NEW.organization_id AND status = 'active'
      ) BEGIN
        SELECT RAISE(ABORT, 'procedure organization must exist and be active');
      END;
    CREATE TABLE IF NOT EXISTS procedure_reviews (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL,
      procedure_id TEXT NOT NULL,
      procedure_version TEXT NOT NULL,
      reviewer_id TEXT NOT NULL,
      decision TEXT NOT NULL,
      checklist_passed INTEGER NOT NULL CHECK(checklist_passed IN (0, 1)),
      security_review_passed INTEGER NOT NULL CHECK(security_review_passed IN (0, 1)),
      report_ref TEXT NOT NULL,
      findings_json TEXT NOT NULL,
      reviewed_at TEXT NOT NULL,
      FOREIGN KEY(organization_id, procedure_id, procedure_version)
        REFERENCES procedure_versions(organization_id, procedure_id, version)
    );
    CREATE TABLE IF NOT EXISTS procedure_publication_requests (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL,
      venture_id TEXT NOT NULL,
      procedure_id TEXT NOT NULL,
      procedure_version TEXT NOT NULL,
      content_digest TEXT NOT NULL,
      request_digest TEXT NOT NULL,
      requested_by TEXT NOT NULL,
      reason TEXT NOT NULL,
      requested_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      FOREIGN KEY(organization_id, procedure_id, procedure_version)
        REFERENCES procedure_versions(organization_id, procedure_id, version)
    );
    CREATE TABLE IF NOT EXISTS procedure_publication_events (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      request_id TEXT NOT NULL REFERENCES procedure_publication_requests(id),
      status TEXT NOT NULL CHECK(status IN ('pending', 'approved', 'rejected', 'published')),
      actor_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      payload_digest TEXT NOT NULL,
      occurred_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS procedure_publication_requests_scope_idx
      ON procedure_publication_requests(organization_id, venture_id, requested_at DESC);
    CREATE TRIGGER IF NOT EXISTS procedure_publication_requests_no_update
      BEFORE UPDATE ON procedure_publication_requests BEGIN
        SELECT RAISE(ABORT, 'procedure publication requests are immutable');
      END;
    CREATE TRIGGER IF NOT EXISTS procedure_publication_requests_no_delete
      BEFORE DELETE ON procedure_publication_requests BEGIN
        SELECT RAISE(ABORT, 'procedure publication requests are immutable');
      END;
    CREATE TRIGGER IF NOT EXISTS procedure_publication_events_no_update
      BEFORE UPDATE ON procedure_publication_events BEGIN
        SELECT RAISE(ABORT, 'procedure publication history is append-only');
      END;
    CREATE TRIGGER IF NOT EXISTS procedure_publication_events_no_delete
      BEFORE DELETE ON procedure_publication_events BEGIN
        SELECT RAISE(ABORT, 'procedure publication history is append-only');
      END;
    CREATE TABLE IF NOT EXISTS procedure_lifecycle_events (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      organization_id TEXT NOT NULL,
      procedure_id TEXT NOT NULL,
      procedure_version TEXT NOT NULL,
      from_status TEXT,
      to_status TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      guards_json TEXT NOT NULL,
      occurred_at TEXT NOT NULL,
      FOREIGN KEY(organization_id, procedure_id, procedure_version)
        REFERENCES procedure_versions(organization_id, procedure_id, version)
    );
    CREATE TRIGGER IF NOT EXISTS procedure_versions_no_update
      BEFORE UPDATE ON procedure_versions BEGIN
        SELECT RAISE(ABORT, 'procedure versions are immutable');
      END;
    CREATE TRIGGER IF NOT EXISTS procedure_versions_no_delete
      BEFORE DELETE ON procedure_versions BEGIN
        SELECT RAISE(ABORT, 'procedure versions are immutable');
      END;
    CREATE TRIGGER IF NOT EXISTS procedure_reviews_no_update
      BEFORE UPDATE ON procedure_reviews BEGIN
        SELECT RAISE(ABORT, 'procedure reviews are append-only');
      END;
    CREATE TRIGGER IF NOT EXISTS procedure_reviews_no_delete
      BEFORE DELETE ON procedure_reviews BEGIN
        SELECT RAISE(ABORT, 'procedure reviews are append-only');
      END;
    CREATE TRIGGER IF NOT EXISTS procedure_lifecycle_no_update
      BEFORE UPDATE ON procedure_lifecycle_events BEGIN
        SELECT RAISE(ABORT, 'procedure lifecycle history is append-only');
      END;
    CREATE TRIGGER IF NOT EXISTS procedure_lifecycle_no_delete
      BEFORE DELETE ON procedure_lifecycle_events BEGIN
        SELECT RAISE(ABORT, 'procedure lifecycle history is append-only');
      END;
  `);
}

function latestLifecycle(db: Database.Database, organizationId: string, procedureId: string, version: string): ProcedureLifecycle | null {
  const row = db.prepare(`
    SELECT to_status FROM procedure_lifecycle_events
    WHERE organization_id = ? AND procedure_id = ? AND procedure_version = ?
    ORDER BY sequence DESC LIMIT 1
  `).get(organizationId, procedureId, version) as Row | undefined;
  return row ? String(row.to_status) as ProcedureLifecycle : null;
}

export function registerProcedureVersion(
  db: Database.Database,
  inputValue: unknown
): RegisteredProcedure {
  const definition = procedureDefinitionSchema.parse(inputValue);
  if (definition.lifecycle !== "proposed" && definition.lifecycle !== "draft") {
    throw new ProcedureRegistryError("INVALID_INITIAL_PROCEDURE_STATE", "A new procedure version must begin as proposed or draft.");
  }
  const transaction = db.transaction(() => {
    const existing = db.prepare(`
      SELECT 1 FROM procedure_versions WHERE organization_id = ? AND procedure_id = ? AND version = ?
    `).get(definition.organizationId, definition.id, definition.version);
    if (existing) throw new ProcedureRegistryError("PROCEDURE_VERSION_EXISTS", "Procedure versions are immutable and cannot be overwritten.");
    db.prepare(`
      INSERT INTO procedure_versions(organization_id, procedure_id, version, definition_json, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      definition.organizationId, definition.id, definition.version,
      JSON.stringify(definition), definition.createdBy, definition.createdAt
    );
    db.prepare(`
      INSERT INTO procedure_lifecycle_events(
        id, organization_id, procedure_id, procedure_version, from_status, to_status, actor_id, reason, guards_json, occurred_at
      ) VALUES (?, ?, ?, ?, NULL, ?, ?, 'Procedure version registered', '{}', ?)
    `).run(
      randomUUID(), definition.organizationId, definition.id, definition.version,
      definition.lifecycle, definition.createdBy, definition.createdAt
    );
    return { definition, currentLifecycle: definition.lifecycle };
  });
  return transaction();
}

export function recordProcedureReview(db: Database.Database, inputValue: unknown): void {
  const review = procedureReviewSchema.parse(inputValue);
  const transaction = db.transaction(() => {
    const row = db.prepare(`
      SELECT created_by FROM procedure_versions
      WHERE organization_id = ? AND procedure_id = ? AND version = ?
    `).get(review.organizationId, review.procedureId, review.version) as Row | undefined;
    if (!row) throw new ProcedureRegistryError("PROCEDURE_VERSION_NOT_FOUND", "The procedure version does not exist in this organization.");
    if (String(row.created_by) === review.reviewerId) {
      throw new ProcedureRegistryError("INDEPENDENT_REVIEW_REQUIRED", "The procedure author cannot review their own version.");
    }
    const lifecycle = latestLifecycle(db, review.organizationId, review.procedureId, review.version);
    if (lifecycle !== "draft" && lifecycle !== "reviewed") {
      throw new ProcedureRegistryError("REVIEW_WINDOW_CLOSED", "Procedure reviews are only accepted while the version is draft or reviewed.");
    }
    db.prepare(`
      INSERT INTO procedure_reviews(
        id, organization_id, procedure_id, procedure_version, reviewer_id, decision,
        checklist_passed, security_review_passed, report_ref, findings_json, reviewed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      randomUUID(), review.organizationId, review.procedureId, review.version, review.reviewerId,
      review.decision, review.checklistPassed ? 1 : 0, review.securityReviewPassed ? 1 : 0,
      review.reportRef, JSON.stringify(review.findings), review.reviewedAt
    );
  });
  transaction();
}

function latestReview(db: Database.Database, organizationId: string, procedureId: string, version: string): Row | undefined {
  return db.prepare(`
    SELECT * FROM procedure_reviews
    WHERE organization_id = ? AND procedure_id = ? AND procedure_version = ?
    ORDER BY rowid DESC LIMIT 1
  `).get(organizationId, procedureId, version) as Row | undefined;
}

export function transitionProcedureLifecycle(
  db: Database.Database,
  input: {
    organizationId: string;
    procedureId: string;
    version: string;
    target: ProcedureLifecycle;
    actorId: string;
    reason: string;
    occurredAt: string;
    guards?: ProcedureGuards;
  }
): RegisteredProcedure {
  const transaction = db.transaction(() => {
    const row = db.prepare(`
      SELECT definition_json, created_by FROM procedure_versions
      WHERE organization_id = ? AND procedure_id = ? AND version = ?
    `).get(input.organizationId, input.procedureId, input.version) as Row | undefined;
    if (!row) throw new ProcedureRegistryError("PROCEDURE_VERSION_NOT_FOUND", "The procedure version does not exist.");
    const definition = procedureDefinitionSchema.parse(JSON.parse(String(row.definition_json)));
    const current = latestLifecycle(db, input.organizationId, input.procedureId, input.version);
    if (!current) throw new ProcedureRegistryError("PROCEDURE_LIFECYCLE_MISSING", "The procedure lifecycle record is missing.");
    const review = latestReview(db, input.organizationId, input.procedureId, input.version);
    const guards: ProcedureGuards = {
      ...input.guards,
      checklistPassed: review?.checklist_passed === 1 && review?.decision === "approved",
      independentReviewApproved: review?.decision === "approved" && String(review?.reviewer_id) !== String(row.created_by),
      securityReviewPassed: review?.security_review_passed === 1
    };
    if ((input.target === "approved" || input.target === "published") && String(row.created_by) === input.actorId) {
      throw new ProcedureRegistryError("SEPARATION_OF_DUTIES_REQUIRED", "The procedure author cannot approve or publish their own version.");
    }
    if ((input.target === "approved" || input.target === "published") && String(review?.reviewer_id) === input.actorId) {
      throw new ProcedureRegistryError("SEPARATION_OF_DUTIES_REQUIRED", "The procedure reviewer cannot approve or publish the same version.");
    }
    const requiresSecurityReview = definition.applicableRiskClasses.some(risk => risk === "high" || risk === "critical");
    const check = evaluateProcedureTransition(current, input.target, guards, requiresSecurityReview);
    if (!check.allowed) throw new ProcedureRegistryError(check.code, check.message);
    if (input.target === "published") {
      const requestId = input.guards?.publicationRequestId;
      const payloadDigest = input.guards?.publicationPayloadDigest;
      const approval = requestId ? db.prepare(`
        SELECT event.status, event.actor_id, event.payload_digest, request.request_digest
        FROM procedure_publication_events AS event
        INNER JOIN procedure_publication_requests AS request ON request.id=event.request_id
        WHERE event.request_id=?
          AND request.organization_id=?
          AND request.procedure_id=?
          AND request.procedure_version=?
        ORDER BY event.sequence DESC LIMIT 1
      `).get(requestId, input.organizationId, input.procedureId, input.version) as Row | undefined : undefined;
      if (
        !input.guards?.humanApproval ||
        approval?.status !== "approved" ||
        String(approval.actor_id) !== input.actorId ||
        String(approval.payload_digest) !== payloadDigest ||
        String(approval.request_digest) !== payloadDigest
      ) {
        throw new ProcedureRegistryError("HUMAN_APPROVAL_REQUIRED", "Publication requires a trusted, exact-payload approval recorded by this authenticated approver.");
      }
    }
    db.prepare(`
      INSERT INTO procedure_lifecycle_events(
        id, organization_id, procedure_id, procedure_version, from_status, to_status, actor_id, reason, guards_json, occurred_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      randomUUID(), input.organizationId, input.procedureId, input.version,
      current, input.target, input.actorId, input.reason, JSON.stringify(guards), input.occurredAt
    );
    return { definition, currentLifecycle: input.target };
  });
  return transaction();
}

export function getProcedureVersion(
  db: Database.Database,
  organizationId: string,
  procedureId: string,
  version: string
): RegisteredProcedure | null {
  const row = db.prepare(`
    SELECT definition_json FROM procedure_versions
    WHERE organization_id = ? AND procedure_id = ? AND version = ?
  `).get(organizationId, procedureId, version) as Row | undefined;
  if (!row) return null;
  const definition = procedureDefinitionSchema.parse(JSON.parse(String(row.definition_json)));
  const currentLifecycle = latestLifecycle(db, organizationId, procedureId, version);
  if (!currentLifecycle) throw new ProcedureRegistryError("PROCEDURE_LIFECYCLE_MISSING", "The procedure lifecycle record is missing.");
  return { definition, currentLifecycle };
}

export function assertProcedureApplicable(
  db: Database.Database,
  organizationId: string,
  procedureId: string,
  version: string,
  risk: OperationRisk,
  acceptanceCriterionIds: string[]
): RegisteredProcedure {
  const registered = getProcedureVersion(db, organizationId, procedureId, version);
  if (!registered) throw new ProcedureRegistryError("PROCEDURE_VERSION_NOT_FOUND", "The referenced procedure version does not exist in this organization.");
  if (registered.currentLifecycle !== "published" && registered.currentLifecycle !== "monitored") {
    throw new ProcedureRegistryError("PROCEDURE_NOT_PUBLISHED", "Operations may only use published or monitored procedures.");
  }
  if (!registered.definition.applicableRiskClasses.includes(risk)) {
    throw new ProcedureRegistryError("PROCEDURE_RISK_MISMATCH", "The procedure is not approved for this operation risk class.");
  }
  const supplied = new Set(acceptanceCriterionIds);
  const missing = registered.definition.acceptanceCriteria.filter(item => item.mandatory && !supplied.has(item.id));
  if (missing.length > 0) {
    throw new ProcedureRegistryError("PROCEDURE_CRITERIA_MISSING", "The operation is missing mandatory acceptance criteria required by its procedure.");
  }
  return registered;
}

export function listProcedureVersions(db: Database.Database, organizationId: string, limit = 50): RegisteredProcedure[] {
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new ProcedureRegistryError("INVALID_LIMIT", "Procedure list limit must be between 1 and 100.");
  }
  const rows = db.prepare(`
    SELECT procedure_id, version FROM procedure_versions
    WHERE organization_id = ?
    ORDER BY created_at DESC, procedure_id, version
    LIMIT ?
  `).all(organizationId, limit) as Row[];
  return rows.flatMap(row => {
    const procedure = getProcedureVersion(db, organizationId, String(row.procedure_id), String(row.version));
    return procedure ? [procedure] : [];
  });
}

export function listProcedureReviews(
  db: Database.Database,
  organizationId: string,
  procedureId: string,
  version: string
): Array<{
  reviewerId: string;
  decision: "approved" | "changes_requested" | "rejected";
  checklistPassed: boolean;
  securityReviewPassed: boolean;
  reportRef: string;
  findings: string[];
  reviewedAt: string;
}> {
  const rows = db.prepare(`
    SELECT * FROM procedure_reviews
    WHERE organization_id = ? AND procedure_id = ? AND procedure_version = ?
    ORDER BY rowid
  `).all(organizationId, procedureId, version) as Row[];
  return rows.map(row => ({
    reviewerId: String(row.reviewer_id),
    decision: String(row.decision) as "approved" | "changes_requested" | "rejected",
    checklistPassed: Number(row.checklist_passed) === 1,
    securityReviewPassed: Number(row.security_review_passed) === 1,
    reportRef: String(row.report_ref),
    findings: JSON.parse(String(row.findings_json)) as string[],
    reviewedAt: String(row.reviewed_at)
  }));
}

export function listProcedureLifecycleEvents(
  db: Database.Database,
  organizationId: string,
  procedureId: string,
  version: string
): Array<{
  fromStatus: ProcedureLifecycle | null;
  toStatus: ProcedureLifecycle;
  actorId: string;
  reason: string;
  guards: ProcedureGuards;
  occurredAt: string;
}> {
  const rows = db.prepare(`
    SELECT * FROM procedure_lifecycle_events
    WHERE organization_id = ? AND procedure_id = ? AND procedure_version = ?
    ORDER BY sequence
  `).all(organizationId, procedureId, version) as Row[];
  return rows.map(row => ({
    fromStatus: row.from_status === null ? null : String(row.from_status) as ProcedureLifecycle,
    toStatus: String(row.to_status) as ProcedureLifecycle,
    actorId: String(row.actor_id),
    reason: String(row.reason),
    guards: JSON.parse(String(row.guards_json)) as ProcedureGuards,
    occurredAt: String(row.occurred_at)
  }));
}

type PublicationRequestRow = {
  id: string;
  organization_id: string;
  venture_id: string;
  procedure_id: string;
  procedure_version: string;
  content_digest: string;
  request_digest: string;
  requested_by: string;
  reason: string;
  requested_at: string;
  expires_at: string;
};

function verifiedProcedureContentDigest(definition: ProcedureDefinition): string {
  const content = {
    organizationId: definition.organizationId,
    id: definition.id,
    version: definition.version,
    title: definition.title,
    domain: definition.domain,
    ownerRole: definition.ownerRole,
    trigger: definition.trigger,
    purpose: definition.purpose,
    scope: definition.scope,
    exclusions: definition.exclusions,
    applicableRiskClasses: definition.applicableRiskClasses,
    requiredInputContracts: definition.requiredInputContracts,
    preconditions: definition.preconditions,
    steps: definition.steps,
    acceptanceCriteria: definition.acceptanceCriteria,
    exceptionRules: definition.exceptionRules,
    recoveryPlan: definition.recoveryPlan,
    evaluationSuiteRef: definition.evaluationSuiteRef
  };
  const computedDigest = createHash("sha256").update(JSON.stringify(content)).digest("hex");
  if (computedDigest !== definition.contentDigest) {
    throw new ProcedureRegistryError("PROCEDURE_CONTENT_DIGEST_MISMATCH", "The stored procedure definition does not match its content digest.");
  }
  return computedDigest;
}

function publicationRequestDigest(input: {
  organizationId: string;
  ventureId: string;
  procedureId: string;
  version: string;
  contentDigest: string;
  requestedBy: string;
  reason: string;
  requestedAt: string;
  expiresAt: string;
}): string {
  return createHash("sha256").update(JSON.stringify(input)).digest("hex");
}

export type ListedPublicationRequest = {
  id: string;
  organizationId: string;
  ventureId: string;
  procedureId: string;
  version: string;
  contentDigest: string;
  requestDigest: string;
  requestedBy: string;
  authorId: string;
  reviewerId: string;
  reason: string;
  requestedAt: string;
  expiresAt: string;
  definition: ProcedureDefinition;
};

export function listProcedurePublicationEvents(
  db: Database.Database,
  organizationId: string,
  ventureId: string,
  procedureId: string,
  version: string
): Array<{ requestId: string; status: string; actorId: string; reason: string; payloadDigest: string; occurredAt: string }> {
  const rows = db.prepare(`
    SELECT event.request_id,event.status,event.actor_id,event.reason,event.payload_digest,event.occurred_at
    FROM procedure_publication_events AS event
    INNER JOIN procedure_publication_requests AS request ON request.id=event.request_id
    WHERE request.organization_id=? AND request.venture_id=? AND request.procedure_id=? AND request.procedure_version=?
    ORDER BY event.sequence
  `).all(organizationId, ventureId, procedureId, version) as Row[];
  return rows.map(row => ({
    requestId: String(row.request_id),
    status: String(row.status),
    actorId: String(row.actor_id),
    reason: String(row.reason),
    payloadDigest: String(row.payload_digest),
    occurredAt: String(row.occurred_at)
  }));
}

export function createProcedurePublicationRequest(
  db: Database.Database,
  input: { organizationId: string; ventureId: string; procedureId: string; version: string; reason: string; requestedBy: string; requestedAt: string }
): ListedPublicationRequest {
  const transaction = db.transaction(() => {
    const row = db.prepare(`
      SELECT definition_json, created_by FROM procedure_versions
      WHERE organization_id=? AND procedure_id=? AND version=?
    `).get(input.organizationId, input.procedureId, input.version) as Row | undefined;
    if (!row) throw new ProcedureRegistryError("PROCEDURE_VERSION_NOT_FOUND", "The procedure version does not exist.");
    if (String(row.created_by) !== input.requestedBy) {
      throw new ProcedureRegistryError("PUBLICATION_REQUEST_AUTHOR_ONLY", "Only the procedure author may request publication of this version.");
    }
    const definition = procedureDefinitionSchema.parse(JSON.parse(String(row.definition_json)));
    const verifiedContentDigest = verifiedProcedureContentDigest(definition);
    const lifecycle = latestLifecycle(db, input.organizationId, input.procedureId, input.version);
    if (lifecycle !== "approved") {
      throw new ProcedureRegistryError("PROCEDURE_NOT_APPROVED", "Only an independently reviewed and approved procedure can enter publication approval.");
    }
    const review = latestReview(db, input.organizationId, input.procedureId, input.version);
    if (!review || review.decision !== "approved" || String(review.reviewer_id) === input.requestedBy) {
      throw new ProcedureRegistryError("INDEPENDENT_REVIEW_REQUIRED", "A current independent approved review is required before publication can be requested.");
    }
    const pending = db.prepare(`
      SELECT request.id FROM procedure_publication_requests AS request
      WHERE request.organization_id=? AND request.venture_id=? AND request.procedure_id=? AND request.procedure_version=?
        AND request.expires_at>?
        AND (SELECT status FROM procedure_publication_events WHERE request_id=request.id ORDER BY sequence DESC LIMIT 1)='pending'
    `).get(input.organizationId, input.ventureId, input.procedureId, input.version, input.requestedAt);
    if (pending) throw new ProcedureRegistryError("PUBLICATION_REQUEST_PENDING", "A publication approval request is already pending for this procedure version and venture.");

    const expiresAt = new Date(Date.parse(input.requestedAt) + 24 * 60 * 60 * 1000).toISOString();
    const digestInput = {
      organizationId: input.organizationId,
      ventureId: input.ventureId,
      procedureId: input.procedureId,
      version: input.version,
      contentDigest: verifiedContentDigest,
      requestedBy: input.requestedBy,
      reason: input.reason,
      requestedAt: input.requestedAt,
      expiresAt
    };
    const requestDigest = publicationRequestDigest(digestInput);
    const id = randomUUID();
    db.prepare(`
      INSERT INTO procedure_publication_requests(
        id,organization_id,venture_id,procedure_id,procedure_version,content_digest,request_digest,
        requested_by,reason,requested_at,expires_at
      ) VALUES(?,?,?,?,?,?,?,?,?,?,?)
    `).run(id, input.organizationId, input.ventureId, input.procedureId, input.version,
      verifiedContentDigest, requestDigest, input.requestedBy, input.reason, input.requestedAt, expiresAt);
    db.prepare("INSERT INTO procedure_publication_events(id,request_id,status,actor_id,reason,payload_digest,occurred_at) VALUES(?,?,'pending',?,?,?,?)")
      .run(randomUUID(), id, input.requestedBy, input.reason, requestDigest, input.requestedAt);
    return {
      id,
      organizationId: input.organizationId,
      ventureId: input.ventureId,
      procedureId: input.procedureId,
      version: input.version,
      contentDigest: verifiedContentDigest,
      requestDigest,
      requestedBy: input.requestedBy,
      authorId: String(row.created_by),
      reviewerId: String(review.reviewer_id),
      reason: input.reason,
      requestedAt: input.requestedAt,
      expiresAt,
      definition
    };
  });
  return transaction();
}

export function listPendingProcedurePublicationRequests(
  db: Database.Database,
  organizationId: string,
  ventureId: string,
  now: string
): ListedPublicationRequest[] {
  const rows = db.prepare(`
    SELECT request.*
    FROM procedure_publication_requests AS request
    WHERE request.organization_id=? AND request.venture_id=?
      AND (SELECT status FROM procedure_publication_events WHERE request_id=request.id ORDER BY sequence DESC LIMIT 1)='pending'
      AND request.expires_at>?
    ORDER BY request.requested_at
  `).all(organizationId, ventureId, now) as PublicationRequestRow[];
  return rows.map(row => {
    const procedure = getProcedureVersion(db, organizationId, row.procedure_id, row.procedure_version);
    const review = latestReview(db, organizationId, row.procedure_id, row.procedure_version);
    if (!procedure || !review) throw new ProcedureRegistryError("PUBLICATION_REQUEST_INTEGRITY_ERROR", "The publication request is missing its immutable procedure or review evidence.");
    return {
      id: row.id,
      organizationId: row.organization_id,
      ventureId: row.venture_id,
      procedureId: row.procedure_id,
      version: row.procedure_version,
      contentDigest: row.content_digest,
      requestDigest: row.request_digest,
      requestedBy: row.requested_by,
      authorId: procedure.definition.createdBy,
      reviewerId: String(review.reviewer_id),
      reason: row.reason,
      requestedAt: row.requested_at,
      expiresAt: row.expires_at,
      definition: procedure.definition
    };
  });
}

export function decideProcedurePublication(
  db: Database.Database,
  input: { organizationId: string; ventureId: string; requestId: string; decision: "approved" | "rejected"; reason: string; actorId: string; actorType: "founder" | "human"; occurredAt: string }
): { decision: "approved" | "rejected"; procedure: RegisteredProcedure } {
  if (input.actorType !== "founder" && input.actorType !== "human") {
    throw new ProcedureRegistryError("HUMAN_APPROVER_REQUIRED", "Only an authenticated human may decide procedure publication.");
  }
  const transaction = db.transaction(() => {
    const row = db.prepare("SELECT * FROM procedure_publication_requests WHERE id=? AND organization_id=? AND venture_id=?")
      .get(input.requestId, input.organizationId, input.ventureId) as PublicationRequestRow | undefined;
    if (!row) throw new ProcedureRegistryError("PUBLICATION_REQUEST_NOT_FOUND", "The publication request does not exist in this scope.");
    const latest = db.prepare("SELECT status FROM procedure_publication_events WHERE request_id=? ORDER BY sequence DESC LIMIT 1")
      .get(input.requestId) as Row | undefined;
    if (latest?.status !== "pending") throw new ProcedureRegistryError("PUBLICATION_REQUEST_ALREADY_DECIDED", "Only pending publication requests can be decided.");
    if (Date.parse(input.occurredAt) >= Date.parse(row.expires_at)) {
      throw new ProcedureRegistryError("PUBLICATION_REQUEST_EXPIRED", "The publication request expired before this decision.");
    }
    const procedureRow = db.prepare("SELECT definition_json FROM procedure_versions WHERE organization_id=? AND procedure_id=? AND version=?")
      .get(input.organizationId, row.procedure_id, row.procedure_version) as Row | undefined;
    if (!procedureRow) throw new ProcedureRegistryError("PROCEDURE_VERSION_NOT_FOUND", "The publication request references a missing procedure version.");
    const definition = procedureDefinitionSchema.parse(JSON.parse(String(procedureRow.definition_json)));
    const verifiedContentDigest = verifiedProcedureContentDigest(definition);
    const digest = publicationRequestDigest({
      organizationId: row.organization_id,
      ventureId: row.venture_id,
      procedureId: row.procedure_id,
      version: row.procedure_version,
      contentDigest: verifiedContentDigest,
      requestedBy: row.requested_by,
      reason: row.reason,
      requestedAt: row.requested_at,
      expiresAt: row.expires_at
    });
    if (digest !== row.request_digest || verifiedContentDigest !== row.content_digest) {
      throw new ProcedureRegistryError("PUBLICATION_PAYLOAD_MISMATCH", "The immutable procedure payload no longer matches the requested publication digest.");
    }
    const current = latestLifecycle(db, row.organization_id, row.procedure_id, row.procedure_version);
    if (current !== "approved") throw new ProcedureRegistryError("PROCEDURE_NOT_APPROVED", "The procedure must remain approved until publication is decided.");
    const review = latestReview(db, row.organization_id, row.procedure_id, row.procedure_version);
    if (!review || review.decision !== "approved") throw new ProcedureRegistryError("INDEPENDENT_REVIEW_REQUIRED", "The independent review is no longer valid.");
    if ([row.requested_by, String(definition.createdBy), String(review.reviewer_id)].includes(input.actorId)) {
      throw new ProcedureRegistryError("SEPARATION_OF_DUTIES_REQUIRED", "The author, requester and reviewer cannot approve or publish this procedure version.");
    }
    if (input.decision === "rejected") {
      db.prepare("INSERT INTO procedure_publication_events(id,request_id,status,actor_id,reason,payload_digest,occurred_at) VALUES(?,?,'rejected',?,?,?,?)")
        .run(randomUUID(), input.requestId, input.actorId, input.reason, row.request_digest, input.occurredAt);
      const procedure = getProcedureVersion(db, row.organization_id, row.procedure_id, row.procedure_version);
      if (!procedure) throw new ProcedureRegistryError("PROCEDURE_VERSION_NOT_FOUND", "The procedure version does not exist.");
      return { decision: "rejected" as const, procedure };
    }

    db.prepare("INSERT INTO procedure_publication_events(id,request_id,status,actor_id,reason,payload_digest,occurred_at) VALUES(?,?,'approved',?,?,?,?)")
      .run(randomUUID(), input.requestId, input.actorId, input.reason, row.request_digest, input.occurredAt);
    const procedure = transitionProcedureLifecycle(db, {
      organizationId: row.organization_id,
      procedureId: row.procedure_id,
      version: row.procedure_version,
      target: "published",
      actorId: input.actorId,
      reason: input.reason,
      occurredAt: input.occurredAt,
      guards: {
        humanApproval: true,
        publicationRequestId: input.requestId,
        publicationPayloadDigest: row.request_digest
      }
    });
    db.prepare("INSERT INTO procedure_publication_events(id,request_id,status,actor_id,reason,payload_digest,occurred_at) VALUES(?,?,'published',?,?,?,?)")
      .run(randomUUID(), input.requestId, input.actorId, input.reason, row.request_digest, input.occurredAt);
    return { decision: "approved" as const, procedure };
  });
  return transaction();
}

