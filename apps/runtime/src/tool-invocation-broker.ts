import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import { policyActionRequestSchema, type PolicyActionRequest } from "@sidon/contracts";
import type { PolicyDecision } from "@sidon/domain";
import { canonicalizeActionPayload, createActionPayloadDigest } from "./action-payload.js";
import { evaluateStoredPolicyAction } from "./policy-store.js";

type Row = Record<string, unknown>;

export class ToolAuthorizationError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "ToolAuthorizationError";
  }
}

export type ToolAuthorizationInput = {
  idempotencyKey: string;
  request: Omit<PolicyActionRequest, "payloadDigest">;
  payload: unknown;
  approvalId?: string;
  now: string;
};

export type ToolAuthorizationResult = {
  authorizationId: string;
  payloadDigest: string;
  decision: PolicyDecision;
  replayed: boolean;
};

export function initializeToolInvocationBroker(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS tool_action_authorizations (
      id TEXT PRIMARY KEY,
      idempotency_key TEXT NOT NULL UNIQUE,
      operation_id TEXT NOT NULL,
      organization_id TEXT NOT NULL,
      venture_id TEXT NOT NULL,
      actor_type TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      tool_ref TEXT NOT NULL,
      action_type TEXT NOT NULL,
      payload_digest TEXT NOT NULL,
      policy_version TEXT NOT NULL,
      approval_id TEXT,
      request_json TEXT NOT NULL,
      outcome TEXT NOT NULL CHECK(outcome IN ('allow', 'deny', 'approval_required')),
      decision_json TEXT NOT NULL,
      requested_at TEXT NOT NULL,
      evaluated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS tool_action_authorizations_scope_idx
      ON tool_action_authorizations(organization_id, venture_id, evaluated_at DESC);
    CREATE TABLE IF NOT EXISTS tool_action_authorization_events (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      authorization_id TEXT NOT NULL REFERENCES tool_action_authorizations(id),
      event_type TEXT NOT NULL CHECK(event_type IN ('evaluated')),
      outcome TEXT NOT NULL CHECK(outcome IN ('allow', 'deny', 'approval_required')),
      actor_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      occurred_at TEXT NOT NULL
    );
    CREATE TRIGGER IF NOT EXISTS tool_action_authorizations_no_update
      BEFORE UPDATE ON tool_action_authorizations BEGIN
        SELECT RAISE(ABORT, 'tool action authorization records are immutable');
      END;
    CREATE TRIGGER IF NOT EXISTS tool_action_authorizations_no_delete
      BEFORE DELETE ON tool_action_authorizations BEGIN
        SELECT RAISE(ABORT, 'tool action authorization records are immutable');
      END;
    CREATE TRIGGER IF NOT EXISTS tool_action_authorization_events_no_update
      BEFORE UPDATE ON tool_action_authorization_events BEGIN
        SELECT RAISE(ABORT, 'tool action authorization events are append-only');
      END;
    CREATE TRIGGER IF NOT EXISTS tool_action_authorization_events_no_delete
      BEFORE DELETE ON tool_action_authorization_events BEGIN
        SELECT RAISE(ABORT, 'tool action authorization events are append-only');
      END;
  `);
}

/**
 * Computes the digest from the actual adapter payload, evaluates current
 * policy inside an immediate transaction, and writes an immutable decision.
 *
 * This function deliberately does not invoke a tool or issue an execution
 * capability. The future dispatcher must re-authorize immediately before
 * invoking an idempotent adapter and persist its side-effect receipt.
 */
export function evaluateAndRecordToolAuthorization(
  db: Database.Database,
  input: ToolAuthorizationInput
): ToolAuthorizationResult {
  if (!input.idempotencyKey.trim() || input.idempotencyKey.length > 128) {
    throw new ToolAuthorizationError("INVALID_IDEMPOTENCY_KEY", "A non-empty idempotency key of at most 128 characters is required.");
  }
  const canonicalPayload = canonicalizeActionPayload(input.payload);
  const payloadDigest = createActionPayloadDigest(input.payload);
  const request = policyActionRequestSchema.parse({
    ...input.request,
    payloadDigest
  });

  const transaction = db.transaction(() => {
    const existing = db.prepare("SELECT id FROM tool_action_authorizations WHERE idempotency_key = ?")
      .get(input.idempotencyKey);
    if (existing) {
      throw new ToolAuthorizationError("IDEMPOTENCY_KEY_REUSED", "This authorization idempotency key has already been recorded. Use a new key for a new authorization attempt.");
    }

    const decision = evaluateStoredPolicyAction(db, request, {
      now: input.now,
      budgetAvailable: true,
      emergencyStop: false,
      ...(input.approvalId ? { approvalId: input.approvalId } : {})
    });

    const authorizationId = randomUUID();
    db.prepare(`
      INSERT INTO tool_action_authorizations(
        id, idempotency_key, operation_id, organization_id, venture_id,
        actor_type, actor_id, tool_ref, action_type, payload_digest,
        policy_version, approval_id, request_json, outcome, decision_json, requested_at, evaluated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      authorizationId,
      input.idempotencyKey,
      request.operationId,
      request.scope.organizationId,
      request.scope.ventureId,
      request.actorType,
      request.actorId,
      request.toolRef,
      request.actionType,
      payloadDigest,
      request.policyVersion,
      input.approvalId ?? null,
      JSON.stringify(request),
      decision.outcome,
      JSON.stringify(decision),
      request.requestedAt,
      input.now
    );

    db.prepare(`
      INSERT INTO tool_action_authorization_events(
        id, authorization_id, event_type, outcome, actor_id, payload_json, occurred_at
      ) VALUES (?, ?, 'evaluated', ?, ?, ?, ?)
    `).run(
      randomUUID(),
      authorizationId,
      decision.outcome,
      request.actorId,
      JSON.stringify({
        decisionCode: decision.code,
        toolRef: request.toolRef,
        actionType: request.actionType,
        payloadDigest,
        payloadBytes: Buffer.byteLength(canonicalPayload, "utf8"),
        approvalId: input.approvalId ?? null
      }),
      input.now
    );

    return { authorizationId, payloadDigest, decision, replayed: false };
  });
  return transaction.immediate();
}

export function getToolAuthorization(
  db: Database.Database,
  authorizationId: string
): ToolAuthorizationResult | null {
  const row = db.prepare(`
    SELECT id, payload_digest, decision_json FROM tool_action_authorizations WHERE id = ?
  `).get(authorizationId) as Row | undefined;
  if (!row) return null;
  return {
    authorizationId: String(row.id),
    payloadDigest: String(row.payload_digest),
    decision: JSON.parse(String(row.decision_json)) as PolicyDecision,
    replayed: true
  };
}
