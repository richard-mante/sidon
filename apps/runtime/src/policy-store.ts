import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import {
  approvalDecisionSchema,
  approvalRequestSchema,
  permissionGrantSchema,
  policyActionRequestSchema,
  type ApprovalDecision,
  type ApprovalRequest,
  type PermissionGrant,
  type PolicyActionRequest
} from "@sidon/contracts";
import { evaluatePolicyAction, type ApprovalSnapshot, type PolicyContext, type PolicyDecision } from "@sidon/domain";
import { isBudgetAvailable, isBudgetReservationAvailable, isEmergencyStopActive } from "./control-store.js";

type Row = Record<string, unknown>;
type PolicyActorType = "founder" | "human" | "agent" | "system";

export class PolicyStoreError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "PolicyStoreError";
  }
}

export type StoredPolicyContext = Omit<PolicyContext, "approval" | "budgetAvailable" | "emergencyStop"> & {
  budgetAvailable?: boolean;
  emergencyStop?: boolean;
  approvalId?: string;
  budgetReservationGroupId?: string;
};

export function initializePolicyStore(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS permission_grants (
      id TEXT NOT NULL,
      version INTEGER NOT NULL,
      grant_json TEXT NOT NULL,
      organization_id TEXT NOT NULL,
      venture_id TEXT NOT NULL,
      issued_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      PRIMARY KEY(id, version)
    );
    CREATE TABLE IF NOT EXISTS permission_grant_events (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      grant_id TEXT NOT NULL,
      grant_version INTEGER NOT NULL,
      event_type TEXT NOT NULL CHECK(event_type IN ('issued', 'revoked')),
      actor_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      occurred_at TEXT NOT NULL,
      FOREIGN KEY(grant_id, grant_version) REFERENCES permission_grants(id, version)
    );
    CREATE TABLE IF NOT EXISTS approval_requests (
      id TEXT PRIMARY KEY,
      operation_id TEXT NOT NULL,
      organization_id TEXT NOT NULL,
      venture_id TEXT NOT NULL,
      action_type TEXT NOT NULL,
      payload_digest TEXT NOT NULL,
      requested_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      request_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS approval_events (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      approval_id TEXT NOT NULL REFERENCES approval_requests(id),
      status TEXT NOT NULL CHECK(status IN ('pending', 'approved', 'denied', 'revoked')),
      actor_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      occurred_at TEXT NOT NULL
    );
    CREATE TRIGGER IF NOT EXISTS permission_grants_no_update
      BEFORE UPDATE ON permission_grants BEGIN
        SELECT RAISE(ABORT, 'permission grant versions are immutable');
      END;
    CREATE TRIGGER IF NOT EXISTS permission_grants_no_delete
      BEFORE DELETE ON permission_grants BEGIN
        SELECT RAISE(ABORT, 'permission grant versions are immutable');
      END;
    CREATE TRIGGER IF NOT EXISTS permission_grant_events_no_update
      BEFORE UPDATE ON permission_grant_events BEGIN
        SELECT RAISE(ABORT, 'permission grant history is append-only');
      END;
    CREATE TRIGGER IF NOT EXISTS permission_grant_events_no_delete
      BEFORE DELETE ON permission_grant_events BEGIN
        SELECT RAISE(ABORT, 'permission grant history is append-only');
      END;
    CREATE TRIGGER IF NOT EXISTS approval_requests_no_update
      BEFORE UPDATE ON approval_requests BEGIN
        SELECT RAISE(ABORT, 'approval requests are immutable');
      END;
    CREATE TRIGGER IF NOT EXISTS approval_requests_no_delete
      BEFORE DELETE ON approval_requests BEGIN
        SELECT RAISE(ABORT, 'approval requests are immutable');
      END;
    CREATE TRIGGER IF NOT EXISTS approval_events_no_update
      BEFORE UPDATE ON approval_events BEGIN
        SELECT RAISE(ABORT, 'approval history is append-only');
      END;
    CREATE TRIGGER IF NOT EXISTS approval_events_no_delete
      BEFORE DELETE ON approval_events BEGIN
        SELECT RAISE(ABORT, 'approval history is append-only');
      END;
  `);
}

export function createPermissionGrant(
  db: Database.Database,
  inputValue: unknown,
  actor: { type: PolicyActorType; id: string },
  reason: string
): PermissionGrant {
  const grant = permissionGrantSchema.parse(inputValue);
  if (actor.type !== "founder" || grant.issuedBy !== actor.id) {
    throw new PolicyStoreError("GRANT_ISSUER_UNAUTHORIZED", "Only an authorized founder may issue permission grants.");
  }
  const transaction = db.transaction(() => {
    const existing = db.prepare("SELECT 1 FROM permission_grants WHERE id = ? AND version = ?")
      .get(grant.id, grant.version);
    if (existing) throw new PolicyStoreError("GRANT_VERSION_EXISTS", "Permission grant versions are immutable.");
    const previous = db.prepare("SELECT version FROM permission_grants WHERE id = ?").all(grant.id) as Row[];
    const highestVersion = previous.reduce((highest, item) => Math.max(highest, Number(item.version)), 0);
    if (grant.version <= highestVersion) throw new PolicyStoreError("GRANT_VERSION_NOT_INCREASING", "A new permission grant version must be greater than every existing version.");
    for (const item of previous) {
      const previousVersion = Number(item.version);
      const latest = db.prepare("SELECT event_type FROM permission_grant_events WHERE grant_id = ? AND grant_version = ? ORDER BY sequence DESC LIMIT 1")
        .get(grant.id, previousVersion) as Row | undefined;
      if (latest?.event_type === "issued") {
        db.prepare(`
          INSERT INTO permission_grant_events(id, grant_id, grant_version, event_type, actor_id, reason, occurred_at)
          VALUES (?, ?, ?, 'revoked', ?, ?, ?)
        `).run(randomUUID(), grant.id, previousVersion, actor.id, `Superseded by version ${grant.version}`, grant.issuedAt);
      }
    }
    db.prepare(`
      INSERT INTO permission_grants(id, version, grant_json, organization_id, venture_id, issued_at, expires_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      grant.id, grant.version, JSON.stringify(grant), grant.scope.organizationId,
      grant.scope.ventureId, grant.issuedAt, grant.expiresAt
    );
    db.prepare(`
      INSERT INTO permission_grant_events(id, grant_id, grant_version, event_type, actor_id, reason, occurred_at)
      VALUES (?, ?, ?, 'issued', ?, ?, ?)
    `).run(randomUUID(), grant.id, grant.version, actor.id, reason, grant.issuedAt);
    return grant;
  });
  return transaction();
}

export function revokePermissionGrant(
  db: Database.Database,
  input: { grantId: string; version: number; reason: string; occurredAt: string },
  actor: { type: PolicyActorType; id: string }
): void {
  if (actor.type !== "founder") throw new PolicyStoreError("GRANT_REVOCATION_UNAUTHORIZED", "Only an authorized founder may revoke permission grants.");
  const transaction = db.transaction(() => {
    const row = db.prepare("SELECT 1 FROM permission_grants WHERE id = ? AND version = ?")
      .get(input.grantId, input.version);
    if (!row) throw new PolicyStoreError("GRANT_NOT_FOUND", "The permission grant does not exist.");
    const latest = db.prepare(`
      SELECT event_type FROM permission_grant_events
      WHERE grant_id = ? AND grant_version = ? ORDER BY sequence DESC LIMIT 1
    `).get(input.grantId, input.version) as Row | undefined;
    if (latest?.event_type !== "issued") throw new PolicyStoreError("GRANT_NOT_ACTIVE", "The permission grant is already revoked.");
    db.prepare(`
      INSERT INTO permission_grant_events(id, grant_id, grant_version, event_type, actor_id, reason, occurred_at)
      VALUES (?, ?, ?, 'revoked', ?, ?, ?)
    `).run(randomUUID(), input.grantId, input.version, actor.id, input.reason, input.occurredAt);
  });
  transaction();
}

function listActiveGrants(db: Database.Database, request: PolicyActionRequest, now: string): PermissionGrant[] {
  const rows = db.prepare(`
    SELECT g.grant_json
    FROM permission_grants g
    JOIN permission_grant_events e
      ON e.grant_id = g.id AND e.grant_version = g.version
    WHERE g.organization_id = ? AND g.venture_id = ?
      AND e.sequence = (
        SELECT MAX(latest.sequence) FROM permission_grant_events latest
        WHERE latest.grant_id = g.id AND latest.grant_version = g.version
      )
      AND e.event_type = 'issued'
      AND g.issued_at <= ? AND g.expires_at > ?
  `).all(request.scope.organizationId, request.scope.ventureId, now, now) as Row[];
  return rows.map(row => permissionGrantSchema.parse(JSON.parse(String(row.grant_json))));
}

export function requestActionApproval(db: Database.Database, inputValue: unknown, requester: { type: PolicyActorType; id: string }): ApprovalRequest {
  const request = approvalRequestSchema.parse(inputValue);
  if (request.requestedBy !== requester.id) throw new PolicyStoreError("REQUESTER_IDENTITY_MISMATCH", "Approval requester must match the authenticated actor.");
  const transaction = db.transaction(() => {
    const existing = db.prepare("SELECT 1 FROM approval_requests WHERE id = ?").get(request.id);
    if (existing) throw new PolicyStoreError("APPROVAL_EXISTS", "Approval request IDs are immutable and cannot be reused.");
    db.prepare(`
      INSERT INTO approval_requests(
        id, operation_id, organization_id, venture_id, action_type, payload_digest,
        requested_at, expires_at, request_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      request.id, request.operationId, request.scope.organizationId, request.scope.ventureId,
      request.actionType, request.payloadDigest, request.requestedAt, request.expiresAt, JSON.stringify(request)
    );
    db.prepare(`
      INSERT INTO approval_events(id, approval_id, status, actor_id, reason, occurred_at)
      VALUES (?, ?, 'pending', ?, 'Approval requested', ?)
    `).run(randomUUID(), request.id, request.requestedBy, request.requestedAt);
    return request;
  });
  return transaction();
}

export function decideActionApproval(
  db: Database.Database,
  inputValue: unknown,
  actor: { type: PolicyActorType; id: string }
): ApprovalDecision {
  const decision = approvalDecisionSchema.parse(inputValue);
  if (actor.type !== "founder" || decision.decidedBy !== actor.id) throw new PolicyStoreError("APPROVER_UNAUTHORIZED", "Only the authenticated authorized human founder may decide consequential approvals.");
  const transaction = db.transaction(() => {
    const requestRow = db.prepare("SELECT request_json FROM approval_requests WHERE id = ?")
      .get(decision.approvalId) as Row | undefined;
    if (!requestRow) throw new PolicyStoreError("APPROVAL_NOT_FOUND", "The approval request does not exist.");
    const request = approvalRequestSchema.parse(JSON.parse(String(requestRow.request_json)));
    if (request.requestedBy === decision.decidedBy) {
      throw new PolicyStoreError("SELF_APPROVAL_DENIED", "The requester cannot approve their own consequential action.");
    }
    if (Date.parse(decision.decidedAt) >= Date.parse(request.expiresAt)) {
      throw new PolicyStoreError("APPROVAL_EXPIRED", "The approval request expired before this decision.");
    }
    const latest = db.prepare("SELECT status FROM approval_events WHERE approval_id = ? ORDER BY sequence DESC LIMIT 1")
      .get(decision.approvalId) as Row | undefined;
    if (latest?.status !== "pending") throw new PolicyStoreError("APPROVAL_ALREADY_DECIDED", "Only pending approval requests can be decided.");
    db.prepare(`
      INSERT INTO approval_events(id, approval_id, status, actor_id, reason, occurred_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(randomUUID(), decision.approvalId, decision.decision, decision.decidedBy, decision.reason, decision.decidedAt);
    return decision;
  });
  return transaction();
}

export function revokeActionApproval(
  db: Database.Database,
  input: { approvalId: string; reason: string; occurredAt: string },
  actor: { type: PolicyActorType; id: string }
): void {
  if (actor.type !== "founder") throw new PolicyStoreError("APPROVER_UNAUTHORIZED", "Only an authorized human founder may revoke consequential approvals.");
  const transaction = db.transaction(() => {
    const request = db.prepare("SELECT 1 FROM approval_requests WHERE id = ?").get(input.approvalId);
    if (!request) throw new PolicyStoreError("APPROVAL_NOT_FOUND", "The approval request does not exist.");
    const latest = db.prepare("SELECT status FROM approval_events WHERE approval_id = ? ORDER BY sequence DESC LIMIT 1")
      .get(input.approvalId) as Row | undefined;
    if (latest?.status !== "pending" && latest?.status !== "approved") {
      throw new PolicyStoreError("APPROVAL_NOT_REVOCABLE", "Only pending or approved requests can be revoked.");
    }
    db.prepare(`
      INSERT INTO approval_events(id, approval_id, status, actor_id, reason, occurred_at)
      VALUES (?, ?, 'revoked', ?, ?, ?)
    `).run(randomUUID(), input.approvalId, actor.id, input.reason, input.occurredAt);
  });
  transaction();
}

export function getApprovalSnapshot(db: Database.Database, approvalId: string, now: string): ApprovalSnapshot | null {
  const row = db.prepare("SELECT request_json FROM approval_requests WHERE id = ?").get(approvalId) as Row | undefined;
  if (!row) return null;
  const request = approvalRequestSchema.parse(JSON.parse(String(row.request_json)));
  const event = db.prepare("SELECT status, actor_id, occurred_at FROM approval_events WHERE approval_id = ? ORDER BY sequence DESC LIMIT 1")
    .get(approvalId) as Row | undefined;
  if (!event) throw new PolicyStoreError("APPROVAL_HISTORY_MISSING", "The approval event history is missing.");
  const status = event.status === "pending" && Date.parse(request.expiresAt) <= Date.parse(now)
    ? "expired"
    : String(event.status) as ApprovalSnapshot["status"];
  return {
    ...request,
    status,
    ...(event.status === "approved" ? { decidedBy: String(event.actor_id), decidedAt: String(event.occurred_at) } : {})
  };
}

export function evaluateStoredPolicyAction(
  db: Database.Database,
  requestValue: unknown,
  context: StoredPolicyContext
): PolicyDecision {
  const request = policyActionRequestSchema.parse(requestValue);
  const grants = listActiveGrants(db, request, context.now);
  const approval = context.approvalId ? getApprovalSnapshot(db, context.approvalId, context.now) ?? undefined : undefined;
  const reservationAvailable = context.budgetReservationGroupId
    ? isBudgetReservationAvailable(db, { ...request, operationId: request.operationId, groupId: context.budgetReservationGroupId }, context.now)
    : isBudgetAvailable(db, request, context.now);
  const budgetAvailable = (context.budgetAvailable ?? true) && reservationAvailable;
  const emergencyStop = (context.emergencyStop ?? false) || isEmergencyStopActive(db, request.scope);
  const policyContext: PolicyContext = {
    now: context.now,
    budgetAvailable,
    emergencyStop,
    ...(context.humanConfirmationDigest ? { humanConfirmationDigest: context.humanConfirmationDigest } : {}),
    ...(approval ? { approval } : {})
  };
  return evaluatePolicyAction(request, grants, policyContext);
}
