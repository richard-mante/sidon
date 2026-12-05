import { randomUUID } from "node:crypto";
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
    if (input.target === "published" && !input.guards?.humanApproval) {
      throw new ProcedureRegistryError("HUMAN_APPROVAL_REQUIRED", "Procedure publication requires explicit human approval.");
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
