import { createHash, randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import { policyActionRequestSchema, type PolicyActionRequest } from "@sidon/contracts";
import type { PolicyDecision } from "@sidon/domain";
import { assertActionPayloadDigest, canonicalizeActionPayload, createActionPayloadDigest } from "./action-payload.js";
import { evaluateStoredPolicyAction } from "./policy-store.js";
import { assertAgentRunLeaseForInvocation, assertAgentRunActiveForRepositoryRead } from "./agent-run-worker.js";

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
  budgetReservationGroupId?: string;
  adapterVersion: string;
  now: string;
};

export type ToolAuthorizationResult = {
  authorizationId: string;
  payloadDigest: string;
  decision: PolicyDecision;
  replayed: boolean;
};

export function initializeAgentRunEvidenceStore(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS agent_run_evidence (
      receipt_id TEXT PRIMARY KEY REFERENCES tool_invocation_receipts(id),
      run_id TEXT NOT NULL REFERENCES agent_runs(id),
      assignment_id TEXT NOT NULL REFERENCES agent_assignments(id),
      organization_id TEXT NOT NULL,
      venture_id TEXT NOT NULL,
      project_id TEXT,
      tool_ref TEXT NOT NULL,
      adapter_version TEXT NOT NULL,
      payload_digest TEXT NOT NULL CHECK(length(payload_digest) = 64),
      output_digest TEXT NOT NULL CHECK(length(output_digest) = 64),
      evidence_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS agent_run_evidence_run_idx
      ON agent_run_evidence(run_id, created_at, receipt_id);
    CREATE TRIGGER IF NOT EXISTS agent_run_evidence_no_update
      BEFORE UPDATE ON agent_run_evidence BEGIN
        SELECT RAISE(ABORT, 'agent run evidence is immutable');
      END;
    CREATE TRIGGER IF NOT EXISTS agent_run_evidence_no_delete
      BEFORE DELETE ON agent_run_evidence BEGIN
        SELECT RAISE(ABORT, 'agent run evidence is immutable');
      END;
  `);
}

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
      adapter_version TEXT NOT NULL,
      action_type TEXT NOT NULL,
      payload_digest TEXT NOT NULL,
      payload_json TEXT,
      policy_version TEXT NOT NULL,
      approval_id TEXT,
      budget_reservation_group_id TEXT,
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
      event_type TEXT NOT NULL CHECK(event_type IN ('evaluated', 'revalidated')),
      outcome TEXT NOT NULL CHECK(outcome IN ('allow', 'deny', 'approval_required')),
      actor_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      occurred_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS tool_invocation_receipts (
      id TEXT PRIMARY KEY,
      authorization_id TEXT NOT NULL REFERENCES tool_action_authorizations(id),
      idempotency_key TEXT NOT NULL UNIQUE,
      adapter_ref TEXT NOT NULL,
      adapter_version TEXT NOT NULL,
      payload_digest TEXT NOT NULL,
      state TEXT NOT NULL CHECK(state IN ('started', 'succeeded', 'failed', 'unknown')),
      receipt_json TEXT,
      error_code TEXT,
      started_at TEXT NOT NULL,
      completed_at TEXT
    );
    CREATE INDEX IF NOT EXISTS tool_invocation_receipts_state_idx
      ON tool_invocation_receipts(state, started_at);
    CREATE TABLE IF NOT EXISTS tool_invocation_receipt_events (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      receipt_id TEXT NOT NULL REFERENCES tool_invocation_receipts(id),
      event_type TEXT NOT NULL CHECK(event_type IN ('started', 'succeeded', 'failed', 'unknown', 'reconciled')),
      actor_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      occurred_at TEXT NOT NULL
    );
    CREATE TRIGGER IF NOT EXISTS tool_invocation_receipts_identity_immutable
      BEFORE UPDATE OF authorization_id, idempotency_key, adapter_ref, adapter_version, payload_digest, started_at
      ON tool_invocation_receipts BEGIN
        SELECT RAISE(ABORT, 'tool invocation receipt identity is immutable');
      END;
    CREATE TRIGGER IF NOT EXISTS tool_invocation_receipts_state_transition
      BEFORE UPDATE ON tool_invocation_receipts
      WHEN NOT (
        (OLD.state = 'started' AND NEW.state IN ('succeeded', 'failed', 'unknown')) OR
        (OLD.state = 'unknown' AND NEW.state IN ('succeeded', 'failed'))
      ) BEGIN
        SELECT RAISE(ABORT, 'invalid tool invocation receipt state transition');
      END;
    CREATE TRIGGER IF NOT EXISTS tool_invocation_receipts_no_delete
      BEFORE DELETE ON tool_invocation_receipts BEGIN
        SELECT RAISE(ABORT, 'tool invocation receipts cannot be deleted');
      END;
    CREATE TRIGGER IF NOT EXISTS tool_invocation_receipt_events_no_update
      BEFORE UPDATE ON tool_invocation_receipt_events BEGIN
        SELECT RAISE(ABORT, 'tool invocation receipt events are append-only');
      END;
    CREATE TRIGGER IF NOT EXISTS tool_invocation_receipt_events_no_delete
      BEFORE DELETE ON tool_invocation_receipt_events BEGIN
        SELECT RAISE(ABORT, 'tool invocation receipt events are append-only');
      END;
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
  initializeAgentRunEvidenceStore(db);
  const authorizationColumns = db.prepare("PRAGMA table_info(tool_action_authorizations)").all() as Array<{ name: string }>;
  if (!authorizationColumns.some((column) => column.name === "payload_json")) {
    db.exec("ALTER TABLE tool_action_authorizations ADD COLUMN payload_json TEXT");
  }
}

/**
 * Computes the digest from the exact adapter identity and payload, evaluates
 * current policy inside an immediate transaction, and writes an immutable
 * decision. Dispatch remains a separate step requiring a live run lease.
 */
/** Binds the approved payload digest to the exact registered adapter implementation. */
export function createToolInvocationPayloadDigest(adapterRef: string, adapterVersion: string, payload: unknown): string {
  return createActionPayloadDigest({ adapterRef, adapterVersion, payload });
}

export function evaluateAndRecordToolAuthorization(
  db: Database.Database,
  input: ToolAuthorizationInput
): ToolAuthorizationResult {
  if (!input.idempotencyKey.trim() || input.idempotencyKey.length > 128) {
    throw new ToolAuthorizationError("INVALID_IDEMPOTENCY_KEY", "A non-empty idempotency key of at most 128 characters is required.");
  }
  if (!input.adapterVersion.trim() || input.adapterVersion.length > 64) {
    throw new ToolAuthorizationError("INVALID_ADAPTER_VERSION", "A non-empty adapter version of at most 64 characters is required.");
  }
  const canonicalPayload = canonicalizeActionPayload({ adapterRef: input.request.toolRef, adapterVersion: input.adapterVersion, payload: input.payload });
  const payloadDigest = createToolInvocationPayloadDigest(input.request.toolRef, input.adapterVersion, input.payload);
  const request = policyActionRequestSchema.parse({
    ...input.request,
    payloadDigest
  });
  if (request.actorType === "agent" && (!request.agentRunId || !input.budgetReservationGroupId)) {
    throw new ToolAuthorizationError("AGENT_RUN_CONTEXT_REQUIRED", "Agent tool authorization must be bound to a live run and its reserved budget.");
  }
  if (request.actorType !== "agent" && input.budgetReservationGroupId) {
    throw new ToolAuthorizationError("UNEXPECTED_BUDGET_RESERVATION", "Only a governed agent run may consume its own reserved budget group.");
  }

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
      ...(input.approvalId ? { approvalId: input.approvalId } : {}),
      ...(input.budgetReservationGroupId ? { budgetReservationGroupId: input.budgetReservationGroupId } : {})
    });

    const authorizationId = randomUUID();
    db.prepare(`
      INSERT INTO tool_action_authorizations(
        id, idempotency_key, operation_id, organization_id, venture_id,
        actor_type, actor_id, tool_ref, adapter_version, action_type, payload_digest, payload_json,
        policy_version, approval_id, budget_reservation_group_id, request_json, outcome, decision_json, requested_at, evaluated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      authorizationId,
      input.idempotencyKey,
      request.operationId,
      request.scope.organizationId,
      request.scope.ventureId,
      request.actorType,
      request.actorId,
      request.toolRef,
      input.adapterVersion,
      request.actionType,
      payloadDigest,
      canonicalPayload,
      request.policyVersion,
      input.approvalId ?? null,
      input.budgetReservationGroupId ?? null,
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


export type ToolInvocationReceiptState = "started" | "succeeded" | "failed" | "unknown";

export type ToolInvocationStartResult =
  | { state: "denied"; decision: PolicyDecision; replayed: false; dispatch: false }
  | {
      state: ToolInvocationReceiptState;
      receiptId: string;
      idempotencyKey: string;
      adapterRef: string;
      adapterVersion: string;
      replayed: boolean;
      dispatch: boolean;
      decision?: PolicyDecision;
    };

export function beginToolInvocation(
  db: Database.Database,
  input: {
    authorizationId: string;
    payload: unknown;
    adapterRef: string;
    adapterVersion: string;
    idempotencyKey: string;
    now: string;
    workerId?: string;
    leaseToken?: string;
  }
): ToolInvocationStartResult {
  if (!input.idempotencyKey.trim() || input.idempotencyKey.length > 128) {
    throw new ToolAuthorizationError("INVALID_IDEMPOTENCY_KEY", "A non-empty invocation idempotency key of at most 128 characters is required.");
  }
  if (!input.adapterRef.trim() || input.adapterRef.length > 128) {
    throw new ToolAuthorizationError("INVALID_ADAPTER_REF", "A non-empty adapter reference of at most 128 characters is required.");
  }

  if (!input.adapterVersion.trim() || input.adapterVersion.length > 64) {
    throw new ToolAuthorizationError("INVALID_ADAPTER_VERSION", "A non-empty adapter version of at most 64 characters is required.");
  }

  const transaction = db.transaction(() => {
    const authorization = db.prepare(`
      SELECT id, request_json, payload_digest, approval_id, budget_reservation_group_id, adapter_version, outcome
      FROM tool_action_authorizations WHERE id = ?
    `).get(input.authorizationId) as Row | undefined;
    if (!authorization) throw new ToolAuthorizationError("AUTHORIZATION_NOT_FOUND", "The tool authorization record does not exist.");

    const request = policyActionRequestSchema.parse(JSON.parse(String(authorization.request_json)));
    const digest = String(authorization.payload_digest);
    if (String(authorization.adapter_version) !== input.adapterVersion) {
      throw new ToolAuthorizationError("ADAPTER_VERSION_MISMATCH", "The registered adapter version differs from the version authorized for this payload.");
    }
    assertActionPayloadDigest({ adapterRef: input.adapterRef, adapterVersion: input.adapterVersion, payload: input.payload }, digest);
    if (input.adapterRef !== request.toolRef) {
      throw new ToolAuthorizationError("ADAPTER_TOOL_MISMATCH", "The selected adapter reference does not match the tool reference authorized by policy.");
    }
    if (authorization.outcome !== "allow") {
      throw new ToolAuthorizationError("AUTHORIZATION_NOT_ALLOWED", "A denied or approval-pending authorization cannot start a tool invocation.");
    }

    const existing = db.prepare(`
      SELECT id, authorization_id, idempotency_key, adapter_ref, adapter_version, payload_digest, state
      FROM tool_invocation_receipts WHERE idempotency_key = ?
    `).get(input.idempotencyKey) as Row | undefined;
    if (existing) {
      if (String(existing.authorization_id) !== input.authorizationId ||
          String(existing.adapter_ref) !== input.adapterRef ||
          String(existing.adapter_version) !== input.adapterVersion ||
          String(existing.payload_digest) !== digest) {
        throw new ToolAuthorizationError("INVOCATION_IDEMPOTENCY_CONFLICT", "The invocation idempotency key is already bound to a different authorization, adapter or payload.");
      }
      return {
        state: String(existing.state) as ToolInvocationReceiptState,
        receiptId: String(existing.id),
        idempotencyKey: String(existing.idempotency_key),
        adapterRef: String(existing.adapter_ref),
        adapterVersion: String(existing.adapter_version),
        replayed: true,
        dispatch: false
      } satisfies ToolInvocationStartResult;
    }

    if (request.actorType === "agent") {
      if (!request.agentRunId || !input.workerId || !input.leaseToken) {
        throw new ToolAuthorizationError("AGENT_RUN_LEASE_REQUIRED", "Agent dispatch requires the live worker ID and lease token.");
      }
      const liveLease = assertAgentRunLeaseForInvocation(db, {
        runId: request.agentRunId,
        workerId: input.workerId,
        leaseToken: input.leaseToken,
        toolRef: request.toolRef,
        actorId: request.actorId,
        operationId: request.operationId,
        scope: request.scope,
        now: input.now
      });
      if (!authorization.budget_reservation_group_id ||
          String(authorization.budget_reservation_group_id) !== liveLease.reservationGroupId) {
        throw new ToolAuthorizationError("RUN_BUDGET_RESERVATION_MISMATCH", "The authorization is not bound to the active run's exact budget reservation.");
      }
    }

    const decision = evaluateStoredPolicyAction(db, request, {
      now: input.now,
      budgetAvailable: true,
      emergencyStop: false,
      ...(authorization.approval_id ? { approvalId: String(authorization.approval_id) } : {}),
      ...(authorization.budget_reservation_group_id ? { budgetReservationGroupId: String(authorization.budget_reservation_group_id) } : {})
    });
    db.prepare(`
      INSERT INTO tool_action_authorization_events(
        id, authorization_id, event_type, outcome, actor_id, payload_json, occurred_at
      ) VALUES (?, ?, 'revalidated', ?, ?, ?, ?)
    `).run(
      randomUUID(),
      input.authorizationId,
      decision.outcome,
      request.actorId,
      JSON.stringify({ decisionCode: decision.code, payloadDigest: digest, adapterRef: input.adapterRef, adapterVersion: input.adapterVersion }),
      input.now
    );
    if (decision.outcome !== "allow") {
      return { state: "denied", decision, replayed: false, dispatch: false } satisfies ToolInvocationStartResult;
    }

    const receiptId = randomUUID();
    db.prepare(`
      INSERT INTO tool_invocation_receipts(
        id, authorization_id, idempotency_key, adapter_ref, adapter_version, payload_digest,
        state, receipt_json, error_code, started_at, completed_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'started', NULL, NULL, ?, NULL)
    `).run(receiptId, input.authorizationId, input.idempotencyKey, input.adapterRef, input.adapterVersion, digest, input.now);
    db.prepare(`
      INSERT INTO tool_invocation_receipt_events(id, receipt_id, event_type, actor_id, payload_json, occurred_at)
      VALUES (?, ?, 'started', ?, ?, ?)
    `).run(
      randomUUID(),
      receiptId,
      request.actorId,
      JSON.stringify({ authorizationId: input.authorizationId, adapterRef: input.adapterRef, adapterVersion: input.adapterVersion, payloadDigest: digest }),
      input.now
    );
    return {
      state: "started",
      receiptId,
      idempotencyKey: input.idempotencyKey,
      adapterRef: input.adapterRef,
      adapterVersion: input.adapterVersion,
      replayed: false,
      dispatch: true,
      decision
    } satisfies ToolInvocationStartResult;
  });
  return transaction.immediate();
}

/**
 * Authorizes one native repository read against the durable invocation receipt
 * and the still-live project-bound agent run. This is called only from the
 * native-host-authenticated runtime channel, never from renderer RPC.
 */
export function authorizeRepositoryRead(
  db: Database.Database,
  input: {
    invocationId: string;
    organizationId: string;
    ventureId: string;
    projectId: string;
    rootId: string;
    rootVersion: number;
    relativePath: string;
    maxBytes: number;
    now: string;
  }
): { runId: string; workerId: string; assignmentId: string; reservationGroupId: string } {
  for (const value of [input.invocationId, input.organizationId, input.ventureId, input.projectId, input.rootId]) {
    if (!value.trim() || value.length > 128) {
      throw new ToolAuthorizationError("INVALID_REPOSITORY_READ_SCOPE", "Repository read authorization requires valid invocation and project scope identifiers.");
    }
  }
  if (!input.relativePath.trim() || input.relativePath.length > 4096 ||
      input.relativePath.includes(String.fromCharCode(0)) || input.relativePath.startsWith("/") ||
      input.relativePath.startsWith("\\") || input.relativePath.includes(":") ||
      input.relativePath.split(/[\\/]/).some((part) => !part || part === "." || part === "..") ||
      !Number.isSafeInteger(input.rootVersion) || input.rootVersion < 1 ||
      !Number.isInteger(input.maxBytes) || input.maxBytes < 1 || input.maxBytes > 256 * 1024) {
    throw new ToolAuthorizationError("INVALID_REPOSITORY_READ_SCOPE", "Repository read path, root version or byte limit is invalid.");
  }
  const nowMs = Date.parse(input.now);
  if (!Number.isFinite(nowMs)) {
    throw new ToolAuthorizationError("INVALID_REPOSITORY_READ_TIMESTAMP", "Repository read authorization requires a valid timestamp.");
  }
  const transaction = db.transaction(() => {
    const row = db.prepare(`
      SELECT r.id AS receipt_id, r.authorization_id, r.state AS receipt_state, r.adapter_ref,
        a.request_json, a.outcome, a.actor_type, a.actor_id, a.tool_ref,
        a.operation_id, a.organization_id, a.venture_id, a.approval_id,
        a.budget_reservation_group_id, a.payload_json, a.adapter_version
      FROM tool_invocation_receipts r
      JOIN tool_action_authorizations a ON a.id = r.authorization_id
      WHERE r.id = ?
    `).get(input.invocationId) as Row | undefined;
    if (!row || String(row.receipt_state) !== "started" ||
        String(row.adapter_ref) !== "repository.read" ||
        String(row.outcome) !== "allow" ||
        String(row.actor_type) !== "agent" ||
        String(row.tool_ref) !== "repository.read") {
      throw new ToolAuthorizationError("REPOSITORY_INVOCATION_NOT_ACTIVE", "The repository read is not bound to an active, authorized agent invocation.");
    }
    const request = policyActionRequestSchema.parse(JSON.parse(String(row.request_json)));
    let authorizedPayload: { adapterRef?: unknown; adapterVersion?: unknown; payload?: unknown };
    try {
      if (typeof row.payload_json !== "string") throw new Error("Missing authorized payload.");
      authorizedPayload = JSON.parse(String(row.payload_json)) as typeof authorizedPayload;
    } catch {
      throw new ToolAuthorizationError("REPOSITORY_AUTHORIZED_PAYLOAD_MISSING", "The durable authorization does not contain its exact approved tool payload.");
    }
    const payload = authorizedPayload.payload as Record<string, unknown> | undefined;
    const hasSinglePath = typeof payload?.relativePath === "string";
    const hasPathList = Array.isArray(payload?.relativePaths);
    const authorizedPaths = hasSinglePath === hasPathList
      ? []
      : hasSinglePath
        ? [payload!.relativePath as string]
        : (payload!.relativePaths as unknown[]).every((path) => typeof path === "string")
          ? payload!.relativePaths as string[]
          : [];
    const authorizedMaxBytes = typeof payload?.maxBytes === "number" ? payload.maxBytes : 256 * 1024;
    if (authorizedPayload.adapterRef !== "repository.read" ||
        authorizedPayload.adapterVersion !== String(row.adapter_version) ||
        payload?.organizationId !== input.organizationId ||
        payload?.ventureId !== input.ventureId ||
        payload?.projectId !== input.projectId ||
        payload?.rootId !== input.rootId ||
        payload?.rootVersion !== input.rootVersion ||
        authorizedPaths.length < 1 ||
        authorizedPaths.length > 20 ||
        new Set(authorizedPaths).size !== authorizedPaths.length ||
        !authorizedPaths.includes(input.relativePath) ||
        !Number.isInteger(input.maxBytes) ||
        input.maxBytes < 1 ||
        input.maxBytes > authorizedMaxBytes) {
      throw new ToolAuthorizationError("REPOSITORY_READ_PAYLOAD_MISMATCH", "The requested repository file or limit differs from the exact approved tool payload.");
    }
    if (request.actorType !== "agent" ||
        request.toolRef !== "repository.read" ||
        !request.agentRunId ||
        request.scope.organizationId !== input.organizationId ||
        request.scope.ventureId !== input.ventureId ||
        request.scope.projectId !== input.projectId ||
        request.actorId !== String(row.actor_id) ||
        request.operationId !== String(row.operation_id) ||
        String(row.organization_id) !== input.organizationId ||
        String(row.venture_id) !== input.ventureId) {
      throw new ToolAuthorizationError("REPOSITORY_INVOCATION_SCOPE_MISMATCH", "The invocation does not authorize repository access to this exact project.");
    }
    const active = assertAgentRunActiveForRepositoryRead(db, {
      runId: request.agentRunId,
      actorId: request.actorId,
      operationId: request.operationId,
      toolRef: request.toolRef,
      scope: {
        organizationId: input.organizationId,
        ventureId: input.ventureId,
        projectId: input.projectId
      },
      now: input.now
    });
    const authorizedReservation = row.budget_reservation_group_id
      ? String(row.budget_reservation_group_id)
      : "";
    if (!authorizedReservation || authorizedReservation !== active.reservationGroupId) {
      throw new ToolAuthorizationError("REPOSITORY_BUDGET_RESERVATION_MISMATCH", "Repository inspection is not covered by the active run's exact budget reservation.");
    }
    const decision = evaluateStoredPolicyAction(db, request, {
      now: input.now,
      budgetAvailable: true,
      emergencyStop: false,
      ...(row.approval_id ? { approvalId: String(row.approval_id) } : {}),
      budgetReservationGroupId: active.reservationGroupId
    });
    db.prepare(`
      INSERT INTO tool_action_authorization_events(
        id, authorization_id, event_type, outcome, actor_id, payload_json, occurred_at
      ) VALUES (?, ?, 'revalidated', ?, ?, ?, ?)
    `).run(
      randomUUID(),
      String(row.authorization_id),
      decision.outcome,
      request.actorId,
      JSON.stringify({ decisionCode: decision.code, repositoryRead: true, invocationId: input.invocationId }),
      input.now
    );
    if (decision.outcome !== "allow") {
      return { denied: true as const };
    }
    return {
      runId: request.agentRunId,
      workerId: active.workerId,
      assignmentId: active.assignmentId,
      reservationGroupId: active.reservationGroupId
    };
  });
  const result = transaction.immediate();
  if ("denied" in result) {
    throw new ToolAuthorizationError("REPOSITORY_READ_POLICY_DENIED", "Current policy no longer permits this repository read.");
  }
  return result;
}

/**
 * Authorizes a bounded repository inventory against the durable invocation
 * receipt and the still-live project-bound agent run.
 */
export function authorizeRepositoryInventory(
  db: Database.Database,
  input: {
    invocationId: string;
    organizationId: string;
    ventureId: string;
    projectId: string;
    rootId: string;
    rootVersion: number;
    maxDepth: number;
    maxEntries: number;
    now: string;
  }
): { runId: string; workerId: string; assignmentId: string; reservationGroupId: string } {
  for (const value of [input.invocationId, input.organizationId, input.ventureId, input.projectId, input.rootId]) {
    if (!value.trim() || value.length > 128) {
      throw new ToolAuthorizationError("INVALID_REPOSITORY_INVENTORY_SCOPE", "Repository inventory authorization requires valid invocation and project scope identifiers.");
    }
  }
  if (!Number.isSafeInteger(input.rootVersion) || input.rootVersion < 1 ||
      !Number.isInteger(input.maxDepth) || input.maxDepth < 1 || input.maxDepth > 8 ||
      !Number.isInteger(input.maxEntries) || input.maxEntries < 1 || input.maxEntries > 5000) {
    throw new ToolAuthorizationError("INVALID_REPOSITORY_INVENTORY_SCOPE", "Repository inventory limits or root version are invalid.");
  }
  if (!Number.isFinite(Date.parse(input.now))) {
    throw new ToolAuthorizationError("INVALID_REPOSITORY_INVENTORY_TIMESTAMP", "Repository inventory authorization requires a valid timestamp.");
  }
  const transaction = db.transaction(() => {
    const row = db.prepare(`
      SELECT r.id AS receipt_id, r.authorization_id, r.state AS receipt_state, r.adapter_ref,
        a.request_json, a.outcome, a.actor_type, a.actor_id, a.tool_ref,
        a.operation_id, a.organization_id, a.venture_id, a.approval_id,
        a.budget_reservation_group_id, a.payload_json, a.adapter_version
      FROM tool_invocation_receipts r
      JOIN tool_action_authorizations a ON a.id = r.authorization_id
      WHERE r.id = ?
    `).get(input.invocationId) as Row | undefined;
    if (!row || String(row.receipt_state) !== "started" ||
        String(row.adapter_ref) !== "repository.inventory" ||
        String(row.outcome) !== "allow" || String(row.actor_type) !== "agent" ||
        String(row.tool_ref) !== "repository.inventory") {
      throw new ToolAuthorizationError("REPOSITORY_INVENTORY_INVOCATION_NOT_ACTIVE", "The repository inventory is not bound to an active, authorized agent invocation.");
    }
    const request = policyActionRequestSchema.parse(JSON.parse(String(row.request_json)));
    let authorizedPayload: { adapterRef?: unknown; adapterVersion?: unknown; payload?: unknown };
    try {
      if (typeof row.payload_json !== "string") throw new Error("Missing authorized payload.");
      authorizedPayload = JSON.parse(String(row.payload_json)) as typeof authorizedPayload;
    } catch {
      throw new ToolAuthorizationError("REPOSITORY_INVENTORY_AUTHORIZED_PAYLOAD_MISSING", "The durable authorization does not contain its exact approved inventory payload.");
    }
    const payload = authorizedPayload.payload as Record<string, unknown> | undefined;
    const authorizedMaxDepth = typeof payload?.maxDepth === "number" ? payload.maxDepth : 8;
    const authorizedMaxEntries = typeof payload?.maxEntries === "number" ? payload.maxEntries : 5000;
    if (authorizedPayload.adapterRef !== "repository.inventory" ||
        authorizedPayload.adapterVersion !== String(row.adapter_version) ||
        payload?.organizationId !== input.organizationId ||
        payload?.ventureId !== input.ventureId ||
        payload?.projectId !== input.projectId ||
        payload?.rootId !== input.rootId ||
        payload?.rootVersion !== input.rootVersion ||
        authorizedMaxDepth !== input.maxDepth ||
        authorizedMaxEntries !== input.maxEntries) {
      throw new ToolAuthorizationError("REPOSITORY_INVENTORY_PAYLOAD_MISMATCH", "The requested repository inventory scope or limits differ from the exact approved tool payload.");
    }
    if (request.actorType !== "agent" || request.toolRef !== "repository.inventory" ||
        !request.agentRunId ||
        request.scope.organizationId !== input.organizationId ||
        request.scope.ventureId !== input.ventureId ||
        request.scope.projectId !== input.projectId ||
        request.actorId !== String(row.actor_id) ||
        request.operationId !== String(row.operation_id) ||
        String(row.organization_id) !== input.organizationId ||
        String(row.venture_id) !== input.ventureId) {
      throw new ToolAuthorizationError("REPOSITORY_INVENTORY_SCOPE_MISMATCH", "The invocation does not authorize repository inventory for this exact project.");
    }
    const active = assertAgentRunActiveForRepositoryRead(db, {
      runId: request.agentRunId,
      actorId: request.actorId,
      operationId: request.operationId,
      toolRef: request.toolRef,
      scope: { organizationId: input.organizationId, ventureId: input.ventureId, projectId: input.projectId },
      now: input.now
    });
    const reservation = row.budget_reservation_group_id ? String(row.budget_reservation_group_id) : "";
    if (!reservation || reservation !== active.reservationGroupId) {
      throw new ToolAuthorizationError("REPOSITORY_INVENTORY_BUDGET_RESERVATION_MISMATCH", "Repository inventory is not covered by the active run's exact budget reservation.");
    }
    const decision = evaluateStoredPolicyAction(db, request, {
      now: input.now,
      budgetAvailable: true,
      emergencyStop: false,
      ...(row.approval_id ? { approvalId: String(row.approval_id) } : {}),
      budgetReservationGroupId: active.reservationGroupId
    });
    db.prepare(`
      INSERT INTO tool_action_authorization_events(
        id, authorization_id, event_type, outcome, actor_id, payload_json, occurred_at
      ) VALUES (?, ?, 'revalidated', ?, ?, ?, ?)
    `).run(
      randomUUID(), String(row.authorization_id), decision.outcome, request.actorId,
      JSON.stringify({ decisionCode: decision.code, repositoryInventory: true, invocationId: input.invocationId }),
      input.now
    );
    if (decision.outcome !== "allow") return { denied: true as const };
    return {
      runId: request.agentRunId,
      workerId: active.workerId,
      assignmentId: active.assignmentId,
      reservationGroupId: active.reservationGroupId
    };
  });
  const result = transaction.immediate();
  if ("denied" in result) {
    throw new ToolAuthorizationError("REPOSITORY_INVENTORY_POLICY_DENIED", "Current policy no longer permits this repository inventory.");
  }
  return result;
}

/** Records a completed adapter call. Receipt metadata is bounded and JSON-only. */
export function completeToolInvocation(
  db: Database.Database,
  input: {
    receiptId: string;
    outcome: "succeeded" | "failed";
    receipt: unknown;
    errorCode?: string;
    actorId: string;
    now: string;
  }
): void {
  if (!input.actorId.trim() || input.actorId.length > 128) {
    throw new ToolAuthorizationError("INVALID_ADAPTER_IDENTITY", "A non-empty adapter identity of at most 128 characters is required.");
  }
  const receiptJson = canonicalizeActionPayload(input.receipt, 16 * 1024);
  if (input.errorCode !== undefined && (input.errorCode.trim().length === 0 || input.errorCode.length > 128)) {
    throw new ToolAuthorizationError("INVALID_ERROR_CODE", "Invocation error codes must contain 1–128 characters.");
  }
  const transaction = db.transaction(() => {
    const row = db.prepare(`
      SELECT r.state, r.authorization_id, r.payload_digest, r.adapter_ref, r.adapter_version,
        a.request_json
      FROM tool_invocation_receipts r
      JOIN tool_action_authorizations a ON a.id = r.authorization_id
      WHERE r.id = ?
    `).get(input.receiptId) as Row | undefined;
    if (!row) throw new ToolAuthorizationError("INVOCATION_RECEIPT_NOT_FOUND", "The invocation receipt does not exist.");
    if (row.state !== "started") {
      throw new ToolAuthorizationError("INVOCATION_NOT_ACTIVE", "Only a started invocation can be completed directly.");
    }
    db.prepare(`
      UPDATE tool_invocation_receipts
      SET state = ?, receipt_json = ?, error_code = ?, completed_at = ?
      WHERE id = ? AND state = 'started'
    `).run(input.outcome, receiptJson, input.errorCode ?? null, input.now, input.receiptId);
    db.prepare(`
      INSERT INTO tool_invocation_receipt_events(id, receipt_id, event_type, actor_id, payload_json, occurred_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      randomUUID(),
      input.receiptId,
      input.outcome,
      input.actorId,
      JSON.stringify({ errorCode: input.errorCode ?? null, receiptBytes: Buffer.byteLength(receiptJson, "utf8") }),
      input.now
    );

    if (input.outcome === "succeeded") {
      let request: PolicyActionRequest;
      try {
        request = policyActionRequestSchema.parse(JSON.parse(String(row.request_json)));
      } catch {
        throw new ToolAuthorizationError("INVOCATION_CONTEXT_INVALID", "The successful invocation has an invalid trusted request context.");
      }
      if (request.actorType === "agent" && request.agentRunId) {
        const run = db.prepare(`
          SELECT assignment_id, organization_id, venture_id, project_id
          FROM agent_runs WHERE id = ?
        `).get(request.agentRunId) as Row | undefined;
        const assignment = run
          ? db.prepare("SELECT agent_id, operation_id, organization_id, venture_id, project_id FROM agent_assignments WHERE id = ?")
              .get(String(run.assignment_id)) as Row | undefined
          : undefined;
        if (!run || !assignment ||
            String(run.organization_id) !== request.scope.organizationId ||
            String(run.venture_id) !== request.scope.ventureId ||
            (String(run.project_id ?? "") || undefined) !== request.scope.projectId ||
            String(assignment.organization_id) !== request.scope.organizationId ||
            String(assignment.venture_id) !== request.scope.ventureId ||
            (String(assignment.project_id ?? "") || undefined) !== request.scope.projectId ||
            String(assignment.agent_id) !== request.actorId ||
            String(assignment.operation_id) !== request.operationId ||
            String(row.adapter_ref) !== request.toolRef ||
            String(row.payload_digest) !== request.payloadDigest) {
          throw new ToolAuthorizationError("EVIDENCE_SCOPE_MISMATCH", "The successful agent tool receipt does not match its run, assignment, scope or approved payload.");
        }
        const outputDigest = createHash("sha256").update(receiptJson, "utf8").digest("hex");
        db.prepare(`
          INSERT INTO agent_run_evidence(
            receipt_id, run_id, assignment_id, organization_id, venture_id, project_id,
            tool_ref, adapter_version, payload_digest, output_digest, evidence_json, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          input.receiptId,
          request.agentRunId,
          String(run.assignment_id),
          request.scope.organizationId,
          request.scope.ventureId,
          request.scope.projectId ?? null,
          request.toolRef,
          String(row.adapter_version),
          String(row.payload_digest),
          outputDigest,
          receiptJson,
          input.now
        );
      }
    }
  });
  transaction.immediate();
}

/**
 * Startup recovery marks unfinished adapter calls unknown. They must be
 * reconciled with the adapter/provider; they are never automatically replayed.
 */
export function recoverInterruptedToolInvocations(db: Database.Database, now: string): number {
  const transaction = db.transaction(() => {
    const rows = db.prepare("SELECT id FROM tool_invocation_receipts WHERE state = 'started'")
      .all() as Row[];
    for (const row of rows) {
      const receiptId = String(row.id);
      db.prepare(`
        UPDATE tool_invocation_receipts SET state = 'unknown', completed_at = ?
        WHERE id = ? AND state = 'started'
      `).run(now, receiptId);
      db.prepare(`
        INSERT INTO tool_invocation_receipt_events(id, receipt_id, event_type, actor_id, payload_json, occurred_at)
        VALUES (?, ?, 'unknown', 'sidon:recovery', '{}', ?)
      `).run(randomUUID(), receiptId, now);
    }
    return rows.length;
  });
  return transaction.immediate();
}

/** Reconciles an interrupted invocation only after an external source is checked. */
export function reconcileUnknownToolInvocation(
  db: Database.Database,
  input: {
    receiptId: string;
    outcome: "succeeded" | "failed";
    receipt: unknown;
    errorCode?: string;
    reconciledBy: { type: "founder" | "system"; id: string };
    reason: string;
    now: string;
  }
): void {
  const receiptJson = canonicalizeActionPayload(input.receipt, 16 * 1024);
  if ((input.reconciledBy.type !== "founder" && input.reconciledBy.type !== "system") || !input.reconciledBy.id.trim() || input.reconciledBy.id.length > 128 || !input.reason.trim() || input.reason.length > 2000) {
    throw new ToolAuthorizationError("RECONCILIATION_CONTEXT_REQUIRED", "Reconciliation requires a trusted founder/system identity (max 128 characters) and a reason (max 2000 characters).");
  }
  if (input.errorCode !== undefined && (input.errorCode.trim().length === 0 || input.errorCode.length > 128)) {
    throw new ToolAuthorizationError("INVALID_ERROR_CODE", "Invocation error codes must contain 1–128 characters.");
  }
  const transaction = db.transaction(() => {
    const row = db.prepare("SELECT state FROM tool_invocation_receipts WHERE id = ?")
      .get(input.receiptId) as Row | undefined;
    if (!row) throw new ToolAuthorizationError("INVOCATION_RECEIPT_NOT_FOUND", "The invocation receipt does not exist.");
    if (row.state !== "unknown") {
      throw new ToolAuthorizationError("INVOCATION_NOT_UNKNOWN", "Only unknown invocations can be reconciled.");
    }
    db.prepare(`
      UPDATE tool_invocation_receipts
      SET state = ?, receipt_json = ?, error_code = ?, completed_at = ?
      WHERE id = ? AND state = 'unknown'
    `).run(input.outcome, receiptJson, input.errorCode ?? null, input.now, input.receiptId);
    db.prepare(`
      INSERT INTO tool_invocation_receipt_events(id, receipt_id, event_type, actor_id, payload_json, occurred_at)
      VALUES (?, ?, 'reconciled', ?, ?, ?)
    `).run(
      randomUUID(),
      input.receiptId,
      input.reconciledBy.id,
      JSON.stringify({ reconcilerType: input.reconciledBy.type, outcome: input.outcome, reason: input.reason, errorCode: input.errorCode ?? null }),
      input.now
    );
  });
  transaction.immediate();
}

export function getToolInvocationReceipt(db: Database.Database, receiptId: string): {
  id: string;
  authorizationId: string;
  idempotencyKey: string;
  adapterRef: string;
  adapterVersion: string;
  payloadDigest: string;
  state: ToolInvocationReceiptState;
  receipt: unknown | null;
  errorCode: string | null;
  startedAt: string;
  completedAt: string | null;
} | null {
  const row = db.prepare("SELECT * FROM tool_invocation_receipts WHERE id = ?").get(receiptId) as Row | undefined;
  if (!row) return null;
  return {
    id: String(row.id),
    authorizationId: String(row.authorization_id),
    idempotencyKey: String(row.idempotency_key),
    adapterRef: String(row.adapter_ref),
    adapterVersion: String(row.adapter_version),
    payloadDigest: String(row.payload_digest),
    state: String(row.state) as ToolInvocationReceiptState,
    receipt: row.receipt_json === null ? null : JSON.parse(String(row.receipt_json)) as unknown,
    errorCode: row.error_code === null ? null : String(row.error_code),
    startedAt: String(row.started_at),
    completedAt: row.completed_at === null ? null : String(row.completed_at)
  };
}


export function getToolAuthorizationDetails(db: Database.Database, authorizationId: string): {
  authorizationId: string;
  request: PolicyActionRequest;
  approvalId: string | null;
  budgetReservationGroupId: string | null;
  adapterVersion: string;
  decision: PolicyDecision;
} | null {
  const row = db.prepare(`
    SELECT id, request_json, approval_id, budget_reservation_group_id, adapter_version, decision_json
    FROM tool_action_authorizations WHERE id = ?
  `).get(authorizationId) as Row | undefined;
  if (!row) return null;
  return {
    authorizationId: String(row.id),
    request: policyActionRequestSchema.parse(JSON.parse(String(row.request_json))),
    approvalId: row.approval_id === null ? null : String(row.approval_id),
    budgetReservationGroupId: row.budget_reservation_group_id === null ? null : String(row.budget_reservation_group_id),
    adapterVersion: String(row.adapter_version),
    decision: JSON.parse(String(row.decision_json)) as PolicyDecision
  };
}

export function markToolInvocationUnknown(
  db: Database.Database,
  input: { receiptId: string; reason: string; actorId: string; now: string }
): void {
  if (!input.reason.trim() || input.reason.length > 2000 ||
      !input.actorId.trim() || input.actorId.length > 128) {
    throw new ToolAuthorizationError("INVALID_INVOCATION_RECOVERY_CONTEXT", "A bounded actor identity and reason are required.");
  }
  const transaction = db.transaction(() => {
    const row = db.prepare("SELECT state FROM tool_invocation_receipts WHERE id = ?")
      .get(input.receiptId) as Row | undefined;
    if (!row) throw new ToolAuthorizationError("INVOCATION_RECEIPT_NOT_FOUND", "The invocation receipt does not exist.");
    if (row.state !== "started") {
      throw new ToolAuthorizationError("INVOCATION_NOT_ACTIVE", "Only a started invocation can be marked unknown.");
    }
    db.prepare(`
      UPDATE tool_invocation_receipts SET state = 'unknown', completed_at = ?
      WHERE id = ? AND state = 'started'
    `).run(input.now, input.receiptId);
    db.prepare(`
      INSERT INTO tool_invocation_receipt_events(id, receipt_id, event_type, actor_id, payload_json, occurred_at)
      VALUES (?, ?, 'unknown', ?, ?, ?)
    `).run(randomUUID(), input.receiptId, input.actorId, JSON.stringify({ reason: input.reason }), input.now);
  });
  transaction.immediate();
}
