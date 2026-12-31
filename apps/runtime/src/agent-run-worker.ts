import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import Database from "better-sqlite3";
import {
  permissionGrantSchema,
  agentRunRecordSchema,
  type AgentAssignmentRecord,
  type AgentRunRecord,
  type PermissionGrant
} from "@sidon/contracts";
import { getAgentProfile } from "./agent-registry.js";
import { getAgentAssignment } from "./agent-execution-store.js";
import { getAgentRun } from "./agent-run-store.js";
import { getOperation, transitionOperation } from "./operation-store.js";
import {
  isBudgetAvailable,
  isEmergencyStopActive,
  releaseBudgetReservation,
  reserveActionBudget
} from "./control-store.js";

type Row = Record<string, unknown>;

export class AgentRunWorkerError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "AgentRunWorkerError";
  }
}

export type AgentRunCheckpoint = {
  id: string;
  runId: string;
  sequence: number;
  payload: Record<string, unknown>;
  payloadDigest: string;
  createdAt: string;
};

export type AgentRunLease = {
  run: AgentRunRecord;
  resumeCheckpoint?: AgentRunCheckpoint;
  workerId: string;
  leaseToken: string;
  acquiredAt: string;
  heartbeatAt: string;
  expiresAt: string;
  reservationGroupId?: string;
};

export function initializeAgentRunWorkerStore(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS agent_run_resumptions (
      run_id TEXT PRIMARY KEY REFERENCES agent_runs(id),
      source_run_id TEXT NOT NULL UNIQUE REFERENCES agent_runs(id),
      checkpoint_json TEXT NOT NULL,
      checkpoint_digest TEXT NOT NULL CHECK(length(checkpoint_digest) = 64),
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS agent_run_checkpoints (
      id TEXT PRIMARY KEY,
      run_id TEXT NOT NULL REFERENCES agent_runs(id),
      sequence INTEGER NOT NULL CHECK(sequence >= 1),
      worker_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      payload_digest TEXT NOT NULL CHECK(length(payload_digest) = 64),
      created_at TEXT NOT NULL,
      UNIQUE(run_id, sequence)
    );
    CREATE INDEX IF NOT EXISTS agent_run_checkpoints_latest_idx
      ON agent_run_checkpoints(run_id, sequence DESC);
    CREATE TRIGGER IF NOT EXISTS agent_run_checkpoints_no_update
      BEFORE UPDATE ON agent_run_checkpoints BEGIN
        SELECT RAISE(ABORT, 'agent run checkpoints are append-only');
      END;
    CREATE TRIGGER IF NOT EXISTS agent_run_checkpoints_no_delete
      BEFORE DELETE ON agent_run_checkpoints BEGIN
        SELECT RAISE(ABORT, 'agent run checkpoints are append-only');
      END;
    CREATE TABLE IF NOT EXISTS agent_run_cancellation_requests (
      run_id TEXT PRIMARY KEY REFERENCES agent_runs(id),
      requested_by TEXT NOT NULL,
      reason TEXT NOT NULL,
      requested_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS agent_run_leases (
      run_id TEXT PRIMARY KEY REFERENCES agent_runs(id),
      worker_id TEXT NOT NULL,
      token_hash TEXT NOT NULL,
      acquired_at TEXT NOT NULL,
      heartbeat_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      reservation_group_id TEXT,
      released_at TEXT
    );
    CREATE INDEX IF NOT EXISTS agent_run_leases_expiry_idx
      ON agent_run_leases(expires_at, released_at);
    CREATE TABLE IF NOT EXISTS agent_run_lease_events (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      run_id TEXT NOT NULL REFERENCES agent_runs(id),
      worker_id TEXT NOT NULL,
      event_type TEXT NOT NULL CHECK(event_type IN (
        'claimed', 'heartbeat', 'expired', 'recovered'
      )),
      payload_json TEXT NOT NULL,
      occurred_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS agent_run_lease_events_idx
      ON agent_run_lease_events(run_id, sequence);
    CREATE TRIGGER IF NOT EXISTS agent_run_lease_events_no_update
      BEFORE UPDATE ON agent_run_lease_events BEGIN
        SELECT RAISE(ABORT, 'agent run lease events are append-only');
      END;
    CREATE TRIGGER IF NOT EXISTS agent_run_lease_events_no_delete
      BEFORE DELETE ON agent_run_lease_events BEGIN
        SELECT RAISE(ABORT, 'agent run lease events are append-only');
      END;
  `);
}

function appendLeaseEvent(
  db: Database.Database,
  runId: string,
  workerId: string,
  eventType: "claimed" | "heartbeat" | "expired" | "recovered",
  payload: unknown,
  occurredAt: string
): void {
  db.prepare(`
    INSERT INTO agent_run_lease_events(id, run_id, worker_id, event_type, payload_json, occurred_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(randomUUID(), runId, workerId, eventType, JSON.stringify(payload), occurredAt);
}

export function recordAgentRunCheckpoint(
  db: Database.Database,
  input: {
    runId: string;
    workerId: string;
    leaseToken: string;
    payload: Record<string, unknown>;
  },
  now = new Date().toISOString()
): Omit<AgentRunCheckpoint, "payload"> {
  if (!input.payload || typeof input.payload !== "object" || Array.isArray(input.payload)) {
    throw new AgentRunWorkerError("INVALID_CHECKPOINT", "A checkpoint must be a JSON object.");
  }
  if (!Number.isFinite(Date.parse(now))) {
    throw new AgentRunWorkerError("INVALID_TIMESTAMP", "The checkpoint timestamp must be valid.");
  }
  let payloadJson: string;
  try {
    const serialized = JSON.stringify(input.payload);
    if (typeof serialized !== "string") {
      throw new Error("Checkpoint serialization produced no JSON value.");
    }
    payloadJson = serialized;
  } catch {
    throw new AgentRunWorkerError("INVALID_CHECKPOINT", "The checkpoint payload must be JSON serializable.");
  }
  if (!payloadJson || Buffer.byteLength(payloadJson, "utf8") > 64 * 1024) {
    throw new AgentRunWorkerError("CHECKPOINT_TOO_LARGE", "Agent checkpoints are limited to 64 KiB.");
  }
  const payloadDigest = createHash("sha256").update(payloadJson, "utf8").digest("hex");
  const transaction = db.transaction(() => {
    const lease = db.prepare("SELECT * FROM agent_run_leases WHERE run_id = ?").get(input.runId) as Row | undefined;
    if (!lease || lease.released_at !== null ||
        String(lease.worker_id) !== input.workerId ||
        Date.parse(String(lease.expires_at)) <= Date.parse(now) ||
        !tokenMatches(String(lease.token_hash), input.leaseToken)) {
      throw new AgentRunWorkerError("LEASE_NOT_OWNED", "Only the current worker holding an unexpired lease can checkpoint a run.");
    }
    const run = db.prepare("SELECT status FROM agent_runs WHERE id = ?").get(input.runId) as Row | undefined;
    if (!run || String(run.status) !== "running") {
      throw new AgentRunWorkerError("RUN_NOT_RUNNING", "Only a running agent run can be checkpointed.");
    }
    if (db.prepare("SELECT 1 FROM agent_run_cancellation_requests WHERE run_id = ?").get(input.runId)) {
      throw new AgentRunWorkerError("RUN_CANCELLATION_REQUESTED", "A cancellation request prevents new checkpoints.");
    }
    const sequenceRow = db.prepare("SELECT COALESCE(MAX(sequence), 0) AS sequence FROM agent_run_checkpoints WHERE run_id = ?")
      .get(input.runId) as Row;
    const sequence = Number(sequenceRow.sequence) + 1;
    const id = randomUUID();
    db.prepare(`
      INSERT INTO agent_run_checkpoints(id, run_id, sequence, worker_id, payload_json, payload_digest, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, input.runId, sequence, input.workerId, payloadJson, payloadDigest, now);
    const assignmentId = String((db.prepare("SELECT assignment_id FROM agent_runs WHERE id = ?").get(input.runId) as Row).assignment_id);
    db.prepare(`
      INSERT INTO agent_run_events(id, run_id, assignment_id, event_type, actor_id, payload_json, occurred_at)
      VALUES (?, ?, ?, 'agent.run.checkpoint_saved', ?, ?, ?)
    `).run(randomUUID(), input.runId, assignmentId, `worker:${input.workerId}`,
      JSON.stringify({ checkpointId: id, sequence, payloadDigest }), now);
    return { id, runId: input.runId, sequence, payloadDigest, createdAt: now };
  });
  return transaction.immediate();
}

export function getLatestAgentRunCheckpoint(db: Database.Database, runId: string): AgentRunCheckpoint | null {
  const row = db.prepare(`
    SELECT id, run_id, sequence, payload_json, payload_digest, created_at
    FROM agent_run_checkpoints WHERE run_id = ? ORDER BY sequence DESC LIMIT 1
  `).get(runId) as Row | undefined;
  if (!row) return null;
  const payloadJson = String(row.payload_json);
  const payloadDigest = createHash("sha256").update(payloadJson, "utf8").digest("hex");
  if (payloadDigest !== String(row.payload_digest)) {
    throw new AgentRunWorkerError("CHECKPOINT_INTEGRITY_FAILURE", "The latest agent checkpoint failed its integrity check.");
  }
  const payload = JSON.parse(payloadJson) as Record<string, unknown>;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new AgentRunWorkerError("CHECKPOINT_INTEGRITY_FAILURE", "The latest agent checkpoint is not a JSON object.");
  }
  return {
    id: String(row.id),
    runId: String(row.run_id),
    sequence: Number(row.sequence),
    payload,
    payloadDigest,
    createdAt: String(row.created_at)
  };
}

export function requestAgentRunCancellation(
  db: Database.Database,
  input: {
    runId: string;
    scope: { organizationId: string; ventureId: string; projectId?: string };
    requestedBy: string;
    reason: string;
  },
  now = new Date().toISOString()
): { run: AgentRunRecord; requested: boolean } {
  if (!input.requestedBy.trim() || input.requestedBy.length > 128 ||
      !input.reason.trim() || input.reason.length > 1000) {
    throw new AgentRunWorkerError("INVALID_CANCELLATION_REQUEST", "A requester and a bounded cancellation reason are required.");
  }
  if (!Number.isFinite(Date.parse(now))) {
    throw new AgentRunWorkerError("INVALID_TIMESTAMP", "The cancellation timestamp must be valid.");
  }
  const transaction = db.transaction(() => {
    const row = db.prepare("SELECT * FROM agent_runs WHERE id = ?").get(input.runId) as Row | undefined;
    if (!row) throw new AgentRunWorkerError("RUN_NOT_FOUND", "The agent run does not exist.");
    const scope = {
      organizationId: String(row.organization_id),
      ventureId: String(row.venture_id),
      ...(row.project_id ? { projectId: String(row.project_id) } : {})
    };
    assertScopeMatches(scope, input.scope);
    const status = String(row.status);
    if (status === "queued") {
      const update = db.prepare(`
        UPDATE agent_runs SET status = 'cancelled', finished_at = ?, updated_at = ?, version = version + 1
        WHERE id = ? AND status = 'queued' AND version = ?
      `).run(now, now, input.runId, Number(row.version));
      if (update.changes !== 1) throw new AgentRunWorkerError("RUN_VERSION_CONFLICT", "The queued run changed before cancellation.");
      db.prepare(`
        INSERT INTO agent_run_events(id, run_id, assignment_id, event_type, actor_id, payload_json, occurred_at)
        VALUES (?, ?, ?, 'agent.run.cancelled', ?, ?, ?)
      `).run(randomUUID(), input.runId, String(row.assignment_id), input.requestedBy,
        JSON.stringify({ reason: input.reason, beforeExecution: true }), now);
      return true;
    }
    if (status !== "running") {
      throw new AgentRunWorkerError("RUN_NOT_CANCELLABLE", "Only queued or running runs can be cancelled.");
    }
    const inserted = db.prepare(`
      INSERT INTO agent_run_cancellation_requests(run_id, requested_by, reason, requested_at)
      VALUES (?, ?, ?, ?) ON CONFLICT(run_id) DO NOTHING
    `).run(input.runId, input.requestedBy, input.reason, now);
    if (inserted.changes === 1) {
      db.prepare(`
        INSERT INTO agent_run_events(id, run_id, assignment_id, event_type, actor_id, payload_json, occurred_at)
        VALUES (?, ?, ?, 'agent.run.cancellation_requested', ?, ?, ?)
      `).run(randomUUID(), input.runId, String(row.assignment_id), input.requestedBy,
        JSON.stringify({ reason: input.reason }), now);
    }
    return true;
  });
  const requested = transaction.immediate();
  const run = getAgentRun(db, input.runId);
  if (!run) throw new AgentRunWorkerError("RUN_NOT_FOUND", "The agent run disappeared after cancellation.");
  return { run, requested };
}

function digestToken(token: string): Buffer {
  return createHash("sha256").update(token, "utf8").digest();
}

function tokenMatches(storedHash: string, candidateToken: string): boolean {
  const stored = Buffer.from(storedHash, "hex");
  const candidate = digestToken(candidateToken);
  return stored.length === candidate.length && timingSafeEqual(stored, candidate);
}

function hasUncertainAgentToolReceipt(db: Database.Database, runId: string, operationId: string): boolean {
  if (!operationId) return true;
  const rows = db.prepare(`
    SELECT r.state, a.request_json
    FROM tool_invocation_receipts r
    JOIN tool_action_authorizations a ON a.id = r.authorization_id
    WHERE r.state IN ('started', 'unknown') AND a.operation_id = ?
  `).all(operationId) as Row[];
  return rows.some(row => {
    try {
      const request = JSON.parse(String(row.request_json)) as { agentRunId?: unknown };
      return request.agentRunId === runId;
    } catch {
      return true;
    }
  });
}

function assertScopeMatches(
  actual: { organizationId: string; ventureId: string; projectId?: string },
  expected: { organizationId: string; ventureId: string; projectId?: string }
): void {
  if (actual.organizationId !== expected.organizationId ||
      actual.ventureId !== expected.ventureId ||
      (actual.projectId ?? null) !== (expected.projectId ?? null)) {
    throw new AgentRunWorkerError("RUN_SCOPE_MISMATCH", "The run does not exist in the requested venture scope.");
  }
}

function activeAssignmentGrants(
  db: Database.Database,
  assignment: AgentAssignmentRecord,
  now: string
): PermissionGrant[] {
  const grants = assignment.permissionGrantRefs.map((grantId) => {
    const row = db.prepare(`
      SELECT g.grant_json
      FROM permission_grants g
      JOIN permission_grant_events e
        ON e.grant_id = g.id AND e.grant_version = g.version
      WHERE g.id = ?
        AND g.organization_id = ?
        AND g.venture_id = ?
        AND g.version = (
          SELECT MAX(latest.version) FROM permission_grants latest
          WHERE latest.id = g.id
        )
        AND g.issued_at <= ?
        AND g.expires_at > ?
        AND e.sequence = (
          SELECT MAX(latest.sequence) FROM permission_grant_events latest
          WHERE latest.grant_id = g.id AND latest.grant_version = g.version
        )
        AND e.event_type = 'issued'
    `).get(
      grantId,
      assignment.scope.organizationId,
      assignment.scope.ventureId,
      now,
      now
    ) as Row | undefined;
    if (!row) {
      throw new AgentRunWorkerError("PERMISSION_GRANT_INACTIVE", `Required permission grant "${grantId}" is missing, expired or revoked.`);
    }
    const grant = permissionGrantSchema.parse(JSON.parse(String(row.grant_json)));
    if (grant.subjectType !== "agent" || grant.subjectId !== assignment.agentId ||
        grant.effect !== "allow" ||
        grant.scope.organizationId !== assignment.scope.organizationId ||
        grant.scope.ventureId !== assignment.scope.ventureId ||
        (grant.scope.projectId !== undefined && grant.scope.projectId !== assignment.scope.projectId)) {
      throw new AgentRunWorkerError("PERMISSION_GRANT_SCOPE_MISMATCH", `Permission grant "${grantId}" does not authorize this agent and scope.`);
    }
    return grant;
  });

  return grants;
}

function assertAssignmentCanStart(
  db: Database.Database,
  assignment: AgentAssignmentRecord,
  now: string,
  expectedOperationStatus: "ready" | "running"
): void {
  if (assignment.status !== "approved" || !assignment.approvedAt || !assignment.approvedBy) {
    throw new AgentRunWorkerError("ASSIGNMENT_NOT_APPROVED", "Only a currently approved assignment can be claimed.");
  }
  if (assignment.scope.projectId) {
    const project = db.prepare(
      "SELECT organization_id, venture_id, status FROM projects WHERE id = ?"
    ).get(assignment.scope.projectId) as Row | undefined;
    if (!project ||
        String(project.organization_id) !== assignment.scope.organizationId ||
        String(project.venture_id) !== assignment.scope.ventureId ||
        String(project.status) !== "active") {
      throw new AgentRunWorkerError(
        "PROJECT_SCOPE_UNAVAILABLE",
        "The assignment's project must remain active in the same organization and venture throughout execution."
      );
    }
  }
  const operation = getOperation(db, assignment.operationId);
  if (!operation ||
      operation.scope.organizationId !== assignment.scope.organizationId ||
      operation.scope.ventureId !== assignment.scope.ventureId ||
      (operation.scope.projectId ?? null) !== (assignment.scope.projectId ?? null) ||
      operation.status !== expectedOperationStatus) {
    throw new AgentRunWorkerError(
      "OPERATION_NOT_EXECUTABLE",
      expectedOperationStatus === "ready"
        ? "The linked operation must be ready before a worker can acquire its first lease."
        : "The linked operation must remain running while its worker lease is active."
    );
  }
  const registered = getAgentProfile(db, assignment.agentId, assignment.profileVersion);
  if (!registered ||
      registered.profile.scope.organizationId !== assignment.scope.organizationId ||
      !registered.profile.scope.ventureIds.includes(assignment.scope.ventureId)) {
    throw new AgentRunWorkerError("AGENT_NOT_ACTIVE", "The exact approved agent profile version must still be active in this venture.");
  }
  if (assignment.scope.projectId !== undefined &&
      !registered.profile.scope.projectIds.includes(assignment.scope.projectId)) {
    throw new AgentRunWorkerError("AGENT_PROJECT_SCOPE_MISMATCH", "The agent profile is not authorized for this project; project access must be explicitly listed.");
  }
  if (registered.currentLifecycle !== "active") {
    throw new AgentRunWorkerError("AGENT_NOT_ACTIVE", "The exact approved agent profile version must still be active in this venture.");
  }
  if (assignment.allowedToolRefs.some((tool) => !registered.profile.toolRefs.includes(tool)) ||
      assignment.permissionGrantRefs.some((grant) => !registered.profile.permissionGrantRefs.includes(grant))) {
    throw new AgentRunWorkerError("ASSIGNMENT_CAPABILITY_CHANGED", "The assignment requests a tool or permission outside its immutable agent profile.");
  }
  const grants = activeAssignmentGrants(db, assignment, now);
  const riskOrder = { low: 0, moderate: 1, high: 2, critical: 3 } as const;
  for (const toolRef of assignment.allowedToolRefs) {
    const matching = grants.filter((grant) => grant.toolRefs.includes(toolRef));
    if (matching.length === 0) {
      throw new AgentRunWorkerError("TOOL_PERMISSION_MISSING", `No active permission grant authorizes tool "${toolRef}".`);
    }
    if (!matching.some((grant) => riskOrder[operation.risk] <= riskOrder[grant.riskCeiling])) {
      throw new AgentRunWorkerError("PERMISSION_RISK_EXCEEDED", `No active permission grant permits "${toolRef}" at this operation risk level.`);
    }
  }
}

export function resumeInterruptedAgentRun(
  db: Database.Database,
  input: {
    runId: string;
    scope: { organizationId: string; ventureId: string; projectId?: string };
    founderId: string;
  },
  now = new Date().toISOString()
): { run: AgentRunRecord; resumedFromRunId: string; checkpointId: string } {
  if (!input.founderId.trim() || input.founderId.length > 128 || !Number.isFinite(Date.parse(now))) {
    throw new AgentRunWorkerError("INVALID_RESUME_REQUEST", "A founder identity and valid timestamp are required.");
  }
  const transaction = db.transaction(() => {
    const sourceRow = db.prepare("SELECT * FROM agent_runs WHERE id = ?").get(input.runId) as Row | undefined;
    if (!sourceRow) throw new AgentRunWorkerError("RUN_NOT_FOUND", "The source agent run does not exist.");
    const source = agentRunRecordSchema.parse({
      id: String(sourceRow.id),
      scope: { organizationId: String(sourceRow.organization_id), ventureId: String(sourceRow.venture_id),
        ...(sourceRow.project_id ? { projectId: String(sourceRow.project_id) } : {}) },
      assignmentId: String(sourceRow.assignment_id), taskType: String(sourceRow.task_type ?? "planning"),
      ...(sourceRow.model_profile_id ? { modelProfileId: String(sourceRow.model_profile_id) } : {}),
      ...(sourceRow.model_profile_version == null ? {} : { modelProfileVersion: Number(sourceRow.model_profile_version) }),
      attempt: Number(sourceRow.attempt), status: String(sourceRow.status),
      createdAt: String(sourceRow.created_at), updatedAt: String(sourceRow.updated_at),
      ...(sourceRow.started_at ? { startedAt: String(sourceRow.started_at) } : {}),
      ...(sourceRow.finished_at ? { finishedAt: String(sourceRow.finished_at) } : {}),
      version: Number(sourceRow.version)
    });
    assertScopeMatches(source.scope, input.scope);
    if (source.status !== "interrupted") {
      throw new AgentRunWorkerError("RUN_NOT_RESUMABLE", "Only an interrupted run can be resumed; cancelled and other terminal runs are ineligible.");
    }
    if (db.prepare("SELECT 1 FROM agent_run_cancellation_requests WHERE run_id = ?").get(source.id) ||
        db.prepare("SELECT 1 FROM agent_run_events WHERE run_id = ? AND event_type = 'agent.run.cancelled'").get(source.id)) {
      throw new AgentRunWorkerError("RUN_CANCELLED", "A founder-cancelled run can never be resumed.");
    }
    if (db.prepare("SELECT 1 FROM agent_run_resumptions WHERE source_run_id = ?").get(source.id)) {
      throw new AgentRunWorkerError("RUN_ALREADY_RESUMED", "This interrupted attempt already has a successor run.");
    }
    const assignment = getAgentAssignment(db, source.assignmentId);
    if (hasUncertainAgentToolReceipt(db, source.id, assignment?.operationId ?? "")) {
      throw new AgentRunWorkerError("UNCERTAIN_TOOL_RECEIPT", "Reconcile every uncertain tool receipt before resuming this run.");
    }
    const checkpoint = getLatestAgentRunCheckpoint(db, source.id);
    const checkpointPayload = checkpoint?.payload;
    const checkpointEvidence = checkpointPayload?.evidenceRefs;
    const checkpointDigests = checkpointPayload?.seenCallDigests;
    if (!checkpoint || !checkpointPayload || source.taskType !== "planning" || !source.modelProfileId || !source.modelProfileVersion ||
        checkpointPayload.version !== 1 || checkpointPayload.phase !== "repository-research" ||
        !Number.isInteger(checkpointPayload.completedTurns) || Number(checkpointPayload.completedTurns) < 1 ||
        Number(checkpointPayload.completedTurns) > 22 ||
        !Array.isArray(checkpointEvidence) || checkpointEvidence.length > 20 ||
        checkpointEvidence.some(reference => typeof reference !== "string" || reference.length > 160) ||
        !Array.isArray(checkpointDigests) || checkpointDigests.length > 20 ||
        checkpointDigests.some(digest => typeof digest !== "string" || !/^[a-f0-9]{64}$/i.test(digest))) {
      throw new AgentRunWorkerError("RESUME_CHECKPOINT_UNAVAILABLE", "A supported, integrity-checked repository research checkpoint with bounded progress metadata is required.");
    }
    const successfulReceipts = db.prepare(`
      SELECT r.id, a.request_json
      FROM tool_invocation_receipts r
      JOIN tool_action_authorizations a ON a.id = r.authorization_id
      WHERE r.state = 'succeeded' AND a.operation_id = ?
    `).all(assignment?.operationId ?? "") as Row[];
    const checkpointEvidenceRefs = new Set(checkpointEvidence as string[]);
    for (const receipt of successfulReceipts) {
      try {
        const request = JSON.parse(String(receipt.request_json)) as { agentRunId?: unknown };
        if (request.agentRunId === source.id &&
            !checkpointEvidenceRefs.has(`sidon:tool-receipt:${String(receipt.id)}`)) {
          throw new AgentRunWorkerError(
            "UNCHECKPOINTED_TOOL_RECEIPT",
            "A successful tool receipt is missing from the latest checkpoint; reconcile or inspect the source run before resuming."
          );
        }
      } catch (error) {
        if (error instanceof AgentRunWorkerError) throw error;
        throw new AgentRunWorkerError("TOOL_RECEIPT_INTEGRITY_FAILURE", "A tool receipt could not be safely associated with the source run.");
      }
    }
    if (!assignment || assignment.status !== "approved" || assignment.approvedBy !== input.founderId || !assignment.approvedAt) {
      throw new AgentRunWorkerError("ASSIGNMENT_REAUTHORIZATION_REQUIRED", "Only the founder who approved the still-approved assignment may authorize its resume.");
    }
    assertScopeMatches(assignment.scope, input.scope);
    const operation = getOperation(db, assignment.operationId);
    if (!operation || operation.status !== "blocked" ||
        operation.scope.organizationId !== input.scope.organizationId ||
        operation.scope.ventureId !== input.scope.ventureId ||
        (operation.scope.projectId ?? null) !== (input.scope.projectId ?? null)) {
      throw new AgentRunWorkerError("OPERATION_NOT_RESUMABLE", "The linked operation must remain blocked in the same scope before founder reauthorization.");
    }
    const dependencies = db.prepare(`SELECT status FROM agent_assignments WHERE id IN (${assignment.dependsOnAssignmentIds.map(() => "?").join(",") || "NULL"})`)
      .all(...assignment.dependsOnAssignmentIds) as Row[];
    if (dependencies.some(item => String(item.status) !== "completed")) {
      throw new AgentRunWorkerError("PREREQUISITES_NOT_SATISFIED", "Every assignment prerequisite must be completed before resuming.");
    }
    const registered = getAgentProfile(db, assignment.agentId, assignment.profileVersion);
    if (!registered || registered.currentLifecycle !== "active" ||
        registered.profile.scope.organizationId !== assignment.scope.organizationId ||
        !registered.profile.scope.ventureIds.includes(assignment.scope.ventureId)) {
      throw new AgentRunWorkerError("AGENT_NOT_ACTIVE", "The exact approved agent profile must remain active before resuming.");
    }
    if (assignment.scope.projectId && !registered.profile.scope.projectIds.includes(assignment.scope.projectId)) {
      throw new AgentRunWorkerError("AGENT_PROJECT_SCOPE_MISMATCH", "The agent profile is not authorized for this project.");
    }
    if (isEmergencyStopActive(db, input.scope)) {
      throw new AgentRunWorkerError("EMERGENCY_STOP", "The emergency stop blocks run resumption.");
    }
    const active = db.prepare(`SELECT id FROM agent_runs WHERE assignment_id = ? AND status IN ('queued','starting','running','awaiting_approval','verifying') LIMIT 1`)
      .get(assignment.id);
    if (active) throw new AgentRunWorkerError("ASSIGNMENT_ALREADY_RUNNING", "Another run for this assignment is already active.");
    const attemptRow = db.prepare("SELECT COUNT(*) AS count FROM agent_runs WHERE assignment_id = ?").get(assignment.id) as Row;
    const attempt = Number(attemptRow.count) + 1;
    if (attempt > assignment.limits.maxAttempts) {
      throw new AgentRunWorkerError("ATTEMPT_LIMIT_REACHED", "The assignment has exhausted its founder-approved attempt limit.");
    }
    const id = randomUUID();
    const budgetAvailable = isBudgetAvailable(db, {
      scope: assignment.scope,
      agentRunId: id,
      estimatedCost: assignment.limits.maxCost
    }, now);
    if (!budgetAvailable) throw new AgentRunWorkerError("BUDGET_UNAVAILABLE", "An active budget with sufficient remaining capacity is required to resume.");
    transitionOperation(db, {
      operationId: operation.id, expectedVersion: operation.version, from: "blocked", to: "ready",
      actorId: input.founderId, reason: "Founder explicitly reauthorized a checkpoint-based successor attempt.",
      occurredAt: now
    }, { prerequisitesSatisfied: true, authorizationSatisfied: true, budgetAvailable: true });
    assertAssignmentCanStart(db, assignment, now, "ready");
    const run = agentRunRecordSchema.parse({
      id, scope: assignment.scope, assignmentId: assignment.id, taskType: source.taskType,
      ...(source.modelProfileId ? { modelProfileId: source.modelProfileId } : {}),
      ...(source.modelProfileVersion ? { modelProfileVersion: source.modelProfileVersion } : {}),
      attempt, status: "queued", createdAt: now, updatedAt: now, version: 1
    });
    db.prepare(`INSERT INTO agent_runs(
      id, assignment_id, organization_id, venture_id, project_id, task_type,
      model_profile_id, model_profile_version, attempt, status,
      created_at, updated_at, started_at, finished_at, version, idempotency_key
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', ?, ?, NULL, NULL, 1, ?)`).run(
      id, assignment.id, assignment.scope.organizationId, assignment.scope.ventureId,
      assignment.scope.projectId ?? null, source.taskType, source.modelProfileId ?? null,
      source.modelProfileVersion ?? null, attempt, now, now, randomUUID()
    );
    const checkpointJson = JSON.stringify(checkpoint);
    const checkpointDigest = createHash("sha256").update(checkpointJson, "utf8").digest("hex");
    db.prepare(`INSERT INTO agent_run_resumptions(run_id, source_run_id, checkpoint_json, checkpoint_digest, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?)`).run(id, source.id, checkpointJson, checkpointDigest, input.founderId, now);
    db.prepare(`INSERT INTO agent_run_events(id, run_id, assignment_id, event_type, actor_id, payload_json, occurred_at)
      VALUES (?, ?, ?, 'agent.run.queued', ?, ?, ?)`).run(randomUUID(), id, assignment.id, input.founderId,
      JSON.stringify({ attempt, assignmentVersion: assignment.version, resumedFromRunId: source.id,
        checkpointId: checkpoint.id, budgetLimit: assignment.limits.maxCost,
        reason: "Founder-authorized successor queued from bounded checkpoint metadata; model conversation is not restored." }), now);
    db.prepare(`INSERT INTO agent_run_events(id, run_id, assignment_id, event_type, actor_id, payload_json, occurred_at)
      VALUES (?, ?, ?, 'agent.run.resumed', ?, ?, ?)`).run(randomUUID(), id, assignment.id, input.founderId,
      JSON.stringify({ sourceRunId: source.id, checkpointId: checkpoint.id, checkpointDigest,
        continuation: "fresh-model-context-from-checkpoint-metadata", priorEvidenceMayNotBeCited: true }), now);
    db.prepare(`INSERT INTO agent_run_events(id, run_id, assignment_id, event_type, actor_id, payload_json, occurred_at)
      VALUES (?, ?, ?, 'agent.run.resume_authorized', ?, ?, ?)`).run(randomUUID(), source.id, assignment.id, input.founderId,
      JSON.stringify({ successorRunId: id, checkpointId: checkpoint.id }), now);
    return { run, resumedFromRunId: source.id, checkpointId: checkpoint.id };
  });
  return transaction.immediate();
}

export function claimAgentRun(
  db: Database.Database,
  input: {
    runId: string;
    scope: { organizationId: string; ventureId: string; projectId?: string };
    workerId: string;
    leaseSeconds: number;
  },
  now = new Date().toISOString()
): AgentRunLease {
  if (!input.workerId.trim() || input.workerId.length > 128) {
    throw new AgentRunWorkerError("INVALID_WORKER_ID", "A worker ID between 1 and 128 characters is required.");
  }
  if (!Number.isInteger(input.leaseSeconds) || input.leaseSeconds < 10 || input.leaseSeconds > 300) {
    throw new AgentRunWorkerError("INVALID_LEASE_DURATION", "Worker leases must be between 10 and 300 seconds.");
  }
  const nowMs = Date.parse(now);
  if (!Number.isFinite(nowMs)) throw new AgentRunWorkerError("INVALID_TIMESTAMP", "The worker timestamp must be a valid ISO timestamp.");

  const transaction = db.transaction(() => {
    const row = db.prepare("SELECT * FROM agent_runs WHERE id = ?").get(input.runId) as Row | undefined;
    if (!row) throw new AgentRunWorkerError("RUN_NOT_FOUND", "The queued agent run does not exist.");
    const run = agentRunRecordSchema.parse({
      id: String(row.id),
      scope: {
        organizationId: String(row.organization_id),
        ventureId: String(row.venture_id),
        ...(row.project_id ? { projectId: String(row.project_id) } : {})
      },
      assignmentId: String(row.assignment_id),
      taskType: String(row.task_type ?? "planning"),
      ...(row.model_profile_id ? { modelProfileId: String(row.model_profile_id) } : {}),
      ...(row.model_profile_version === null || row.model_profile_version === undefined ? {} : { modelProfileVersion: Number(row.model_profile_version) }),
      attempt: Number(row.attempt),
      status: String(row.status),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      ...(row.started_at ? { startedAt: String(row.started_at) } : {}),
      ...(row.finished_at ? { finishedAt: String(row.finished_at) } : {}),
      version: Number(row.version)
    });
    assertScopeMatches(run.scope, input.scope);
    if (run.status !== "queued") {
      throw new AgentRunWorkerError("RUN_NOT_QUEUED", "Only a queued run can acquire its first worker lease.");
    }
    const existingLease = db.prepare("SELECT released_at, expires_at FROM agent_run_leases WHERE run_id = ?")
      .get(run.id) as Row | undefined;
    if (existingLease) {
      if (existingLease.released_at === null && Date.parse(String(existingLease.expires_at)) > nowMs) {
        throw new AgentRunWorkerError("RUN_ALREADY_LEASED", "Another worker currently owns this run.");
      }
      throw new AgentRunWorkerError("LEASE_RECOVERY_REQUIRED", "An expired or released lease must be reconciled before this run can be claimed.");
    }

    const assignment = getAgentAssignment(db, run.assignmentId);
    if (!assignment) throw new AgentRunWorkerError("ASSIGNMENT_NOT_FOUND", "The approved assignment no longer exists.");
    assertScopeMatches(assignment.scope, input.scope);
    assertAssignmentCanStart(db, assignment, now, "ready");

    const queuedEvent = db.prepare(`
      SELECT payload_json FROM agent_run_events
      WHERE run_id = ? AND event_type = 'agent.run.queued'
      ORDER BY sequence ASC LIMIT 1
    `).get(run.id) as Row | undefined;
    if (!queuedEvent) throw new AgentRunWorkerError("RUN_QUEUE_EVIDENCE_MISSING", "The original queue event is missing.");
    const queuePayload = JSON.parse(String(queuedEvent.payload_json)) as { assignmentVersion?: number };
    if (queuePayload.assignmentVersion !== assignment.version) {
      throw new AgentRunWorkerError("ASSIGNMENT_VERSION_CHANGED", "The assignment changed after this run was queued; a new founder-approved run is required.");
    }
    if (run.attempt > assignment.limits.maxAttempts) {
      throw new AgentRunWorkerError("ATTEMPT_LIMIT_REACHED", "The assignment attempt limit has been reached.");
    }
    const activeAssignmentRun = db.prepare(`
      SELECT id FROM agent_runs
      WHERE assignment_id = ? AND id <> ?
        AND status IN ('starting', 'running', 'awaiting_approval', 'verifying')
      LIMIT 1
    `).get(assignment.id, run.id);
    if (activeAssignmentRun) {
      throw new AgentRunWorkerError("ASSIGNMENT_ALREADY_RUNNING", "Only one run for an assignment may execute at a time.");
    }
    if (isEmergencyStopActive(db, run.scope)) {
      throw new AgentRunWorkerError("EMERGENCY_STOP", "The organization or venture emergency stop blocks worker claims.");
    }

    // Even explicitly free local-model work must be covered by an active budget.
    // A zero-value reservation records that governance check and keeps recovery auditable.
    const reservationGroupId = randomUUID();
    reserveActionBudget(db, {
      groupId: reservationGroupId,
      operationId: assignment.operationId,
      scope: assignment.scope,
      agentRunId: run.id,
      amount: assignment.limits.maxCost.amount,
      currency: assignment.limits.maxCost.currency,
      actorId: `worker:${input.workerId}`,
      reason: "Reserve the founder-approved run cost ceiling before worker execution.",
      occurredAt: now
    });

    const leaseToken = randomUUID();
    const expiresAt = new Date(Math.min(
      nowMs + input.leaseSeconds * 1000,
      nowMs + assignment.limits.maxDurationSeconds * 1000
    )).toISOString();
    const update = db.prepare(`
      UPDATE agent_runs
      SET status = 'running', started_at = ?, updated_at = ?, version = version + 1
      WHERE id = ? AND status = 'queued' AND version = ?
    `).run(now, now, run.id, run.version);
    if (update.changes !== 1) {
      throw new AgentRunWorkerError("RUN_VERSION_CONFLICT", "The run changed while the worker was acquiring its lease.");
    }
    const currentOperation = getOperation(db, assignment.operationId);
    if (!currentOperation || currentOperation.status !== "ready") {
      throw new AgentRunWorkerError("OPERATION_NOT_EXECUTABLE", "The linked operation is no longer ready for execution.");
    }
    transitionOperation(db, {
      operationId: currentOperation.id,
      expectedVersion: currentOperation.version,
      from: "ready",
      to: "running",
      actorId: `worker:${input.workerId}`,
      reason: "A governed agent run acquired its execution lease.",
      occurredAt: now
    }, { authorizationSatisfied: true, executionLeaseAcquired: true });
    db.prepare(`
      INSERT INTO agent_run_leases(
        run_id, worker_id, token_hash, acquired_at, heartbeat_at, expires_at,
        reservation_group_id, released_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL)
    `).run(
      run.id, input.workerId, digestToken(leaseToken).toString("hex"), now, now, expiresAt,
      reservationGroupId ?? null
    );
    db.prepare(`
      INSERT INTO agent_run_events(id, run_id, assignment_id, event_type, actor_id, payload_json, occurred_at)
      VALUES (?, ?, ?, 'agent.run.claimed', ?, ?, ?)
    `).run(randomUUID(), run.id, run.assignmentId, `worker:${input.workerId}`, JSON.stringify({
      workerId: input.workerId,
      leaseExpiresAt: expiresAt,
      reservationGroupId: reservationGroupId ?? null,
      budgetReserved: reservationGroupId !== undefined,
      modelAndToolExecution: "disabled"
    }), now);
    appendLeaseEvent(db, run.id, input.workerId, "claimed", {
      leaseExpiresAt: expiresAt,
      reservationGroupId: reservationGroupId ?? null
    }, now);

    const resumeRow = db.prepare("SELECT checkpoint_json, checkpoint_digest FROM agent_run_resumptions WHERE run_id = ?").get(run.id) as Row | undefined;
    let resumeCheckpoint: AgentRunCheckpoint | undefined;
    if (resumeRow) {
      const serialized = String(resumeRow.checkpoint_json);
      const digest = createHash("sha256").update(serialized, "utf8").digest("hex");
      if (digest !== String(resumeRow.checkpoint_digest)) {
        throw new AgentRunWorkerError("CHECKPOINT_INTEGRITY_FAILURE", "The resume checkpoint failed its integrity check.");
      }
      resumeCheckpoint = JSON.parse(serialized) as AgentRunCheckpoint;
    }
    const updated = db.prepare("SELECT * FROM agent_runs WHERE id = ?").get(run.id) as Row;
    return {
      ...(resumeCheckpoint ? { resumeCheckpoint } : {}),
      run: {
        id: String(updated.id),
        scope: run.scope,
        assignmentId: String(updated.assignment_id),
        attempt: Number(updated.attempt),
        status: String(updated.status) as AgentRunRecord["status"],
        createdAt: String(updated.created_at),
        updatedAt: String(updated.updated_at),
        startedAt: String(updated.started_at),
        version: Number(updated.version)
      },
      workerId: input.workerId,
      leaseToken,
      acquiredAt: now,
      heartbeatAt: now,
      expiresAt,
      ...(reservationGroupId ? { reservationGroupId } : {})
    };
  });
  return transaction.immediate();
}


/**
 * Revalidates the live run lease and approved assignment immediately before
 * a tool invocation. The returned reservation belongs to this exact run.
 */
export function assertAgentRunLeaseForInvocation(
  db: Database.Database,
  input: {
    runId: string;
    workerId: string;
    leaseToken: string;
    toolRef: string;
    actorId: string;
    operationId: string;
    scope: { organizationId: string; ventureId: string; projectId?: string };
    now: string;
  }
): { reservationGroupId: string; assignmentId: string } {
  if (!input.workerId.trim() || input.workerId.length > 128 ||
      !input.leaseToken.trim() || !input.toolRef.trim() || !input.actorId.trim()) {
    throw new AgentRunWorkerError("INVALID_INVOCATION_LEASE", "Worker, lease, actor and tool identity are required.");
  }
  const nowMs = Date.parse(input.now);
  if (!Number.isFinite(nowMs)) throw new AgentRunWorkerError("INVALID_TIMESTAMP", "The invocation timestamp must be valid.");

  const transaction = db.transaction(() => {
    const lease = db.prepare("SELECT * FROM agent_run_leases WHERE run_id = ?").get(input.runId) as Row | undefined;
    if (!lease || lease.released_at !== null ||
        String(lease.worker_id) !== input.workerId ||
        !tokenMatches(String(lease.token_hash), input.leaseToken) ||
        Date.parse(String(lease.expires_at)) <= nowMs) {
      throw new AgentRunWorkerError("LEASE_NOT_OWNED", "The agent worker does not hold a current, unexpired lease for this run.");
    }

    if (db.prepare("SELECT 1 FROM agent_run_cancellation_requests WHERE run_id = ?").get(input.runId)) {
      throw new AgentRunWorkerError("RUN_CANCELLATION_REQUESTED", "The founder requested cancellation; stop before further tool activity.");
    }
    const run = db.prepare("SELECT * FROM agent_runs WHERE id = ?").get(input.runId) as Row | undefined;
    if (!run || String(run.status) !== "running" || !run.started_at) {
      throw new AgentRunWorkerError("RUN_NOT_RUNNING", "Only a running agent run can invoke a tool.");
    }
    const assignment = getAgentAssignment(db, String(run.assignment_id));
    if (!assignment) throw new AgentRunWorkerError("ASSIGNMENT_NOT_FOUND", "The run's assignment no longer exists.");
    assertScopeMatches(assignment.scope, input.scope);
    if (assignment.agentId !== input.actorId || assignment.operationId !== input.operationId ||
        !assignment.allowedToolRefs.includes(input.toolRef)) {
      throw new AgentRunWorkerError("INVOCATION_OUTSIDE_ASSIGNMENT", "The agent, operation, scope or tool is outside the founder-approved assignment.");
    }
    assertAssignmentCanStart(db, assignment, input.now, "running");

    const queuedEvent = db.prepare(`
      SELECT payload_json FROM agent_run_events
      WHERE run_id = ? AND event_type = 'agent.run.queued'
      ORDER BY sequence ASC LIMIT 1
    `).get(input.runId) as Row | undefined;
    const queuedVersion = queuedEvent
      ? (JSON.parse(String(queuedEvent.payload_json)) as { assignmentVersion?: number }).assignmentVersion
      : undefined;
    if (queuedVersion !== assignment.version) {
      throw new AgentRunWorkerError("ASSIGNMENT_VERSION_CHANGED", "The approved assignment changed while the run was active.");
    }
    if (isEmergencyStopActive(db, assignment.scope)) {
      throw new AgentRunWorkerError("EMERGENCY_STOP", "The emergency stop blocks tool invocation.");
    }
    const maximumEnd = Date.parse(String(run.started_at)) + assignment.limits.maxDurationSeconds * 1000;
    if (nowMs >= maximumEnd) {
      throw new AgentRunWorkerError("RUN_DURATION_LIMIT", "The assignment's maximum execution duration has elapsed.");
    }
    const reservationGroupId = lease.reservation_group_id ? String(lease.reservation_group_id) : "";
    if (!reservationGroupId) {
      throw new AgentRunWorkerError("RUN_BUDGET_RESERVATION_MISSING", "The active run has no budget reservation.");
    }
    return { reservationGroupId, assignmentId: assignment.id };
  });
  return transaction.immediate();
}

/**
 * Revalidates the active run and assignment for a native repository read.
 * This path is callable only through the native-host-authenticated runtime
 * channel and is bound to a durable, started invocation receipt.
 */
export function assertAgentRunActiveForRepositoryRead(
  db: Database.Database,
  input: {
    runId: string;
    actorId: string;
    operationId: string;
    toolRef: string;
    scope: { organizationId: string; ventureId: string; projectId: string };
    now: string;
  }
): { workerId: string; reservationGroupId: string; assignmentId: string } {
  const nowMs = Date.parse(input.now);
  if (!Number.isFinite(nowMs)) {
    throw new AgentRunWorkerError("INVALID_TIMESTAMP", "The repository read timestamp must be valid.");
  }
  const transaction = db.transaction(() => {
    const lease = db.prepare("SELECT * FROM agent_run_leases WHERE run_id = ?").get(input.runId) as Row | undefined;
    if (!lease || lease.released_at !== null || Date.parse(String(lease.expires_at)) <= nowMs) {
      throw new AgentRunWorkerError("LEASE_NOT_OWNED", "Repository access requires a current, unexpired agent run lease.");
    }
    const run = db.prepare("SELECT * FROM agent_runs WHERE id = ?").get(input.runId) as Row | undefined;
    if (!run || String(run.status) !== "running" || !run.started_at ||
        String(run.organization_id) !== input.scope.organizationId ||
        String(run.venture_id) !== input.scope.ventureId ||
        String(run.project_id ?? "") !== input.scope.projectId) {
      throw new AgentRunWorkerError("RUN_SCOPE_MISMATCH", "The active run is not available in the requested project scope.");
    }
    const assignment = getAgentAssignment(db, String(run.assignment_id));
    if (!assignment) throw new AgentRunWorkerError("ASSIGNMENT_NOT_FOUND", "The run's assignment no longer exists.");
    assertScopeMatches(assignment.scope, input.scope);
    if (assignment.agentId !== input.actorId || assignment.operationId !== input.operationId ||
        !assignment.allowedToolRefs.includes(input.toolRef) || !["repository.read", "repository.inventory"].includes(input.toolRef)) {
      throw new AgentRunWorkerError("INVOCATION_OUTSIDE_ASSIGNMENT", "Repository access is outside the founder-approved assignment.");
    }
    assertAssignmentCanStart(db, assignment, input.now, "running");
    const queuedEvent = db.prepare(
      "SELECT payload_json FROM agent_run_events WHERE run_id = ? AND event_type = 'agent.run.queued' ORDER BY sequence ASC LIMIT 1"
    ).get(input.runId) as Row | undefined;
    const queuedVersion = queuedEvent
      ? (JSON.parse(String(queuedEvent.payload_json)) as { assignmentVersion?: number }).assignmentVersion
      : undefined;
    if (queuedVersion !== assignment.version) {
      throw new AgentRunWorkerError("ASSIGNMENT_VERSION_CHANGED", "The approved assignment changed while the run was active.");
    }
    if (isEmergencyStopActive(db, assignment.scope)) {
      throw new AgentRunWorkerError("EMERGENCY_STOP", "The emergency stop blocks repository inspection.");
    }
    const maximumEnd = Date.parse(String(run.started_at)) + assignment.limits.maxDurationSeconds * 1000;
    if (nowMs >= maximumEnd) {
      throw new AgentRunWorkerError("RUN_DURATION_LIMIT", "The assignment's maximum execution duration has elapsed.");
    }
    const reservationGroupId = lease.reservation_group_id ? String(lease.reservation_group_id) : "";
    if (!reservationGroupId) {
      throw new AgentRunWorkerError("RUN_BUDGET_RESERVATION_MISSING", "The active run has no budget reservation.");
    }
    return {
      workerId: String(lease.worker_id),
      reservationGroupId,
      assignmentId: assignment.id
    };
  });
  return transaction.immediate();
}

export function heartbeatAgentRunLease(
  db: Database.Database,
  input: {
    runId: string;
    workerId: string;
    leaseToken: string;
    leaseSeconds: number;
  },
  now = new Date().toISOString()
): { expiresAt: string } {
  if (!Number.isInteger(input.leaseSeconds) || input.leaseSeconds < 10 || input.leaseSeconds > 300) {
    throw new AgentRunWorkerError("INVALID_LEASE_DURATION", "Worker leases must be between 10 and 300 seconds.");
  }
  const nowMs = Date.parse(now);
  if (!Number.isFinite(nowMs)) throw new AgentRunWorkerError("INVALID_TIMESTAMP", "The worker timestamp must be a valid ISO timestamp.");
  const transaction = db.transaction(() => {
    if (db.prepare("SELECT 1 FROM agent_run_cancellation_requests WHERE run_id = ?").get(input.runId)) {
      throw new AgentRunWorkerError("RUN_CANCELLATION_REQUESTED", "The founder requested cancellation; stop the running executor.");
    }
    const lease = db.prepare("SELECT * FROM agent_run_leases WHERE run_id = ?").get(input.runId) as Row | undefined;
    if (!lease || lease.released_at !== null ||
        String(lease.worker_id) !== input.workerId ||
        !tokenMatches(String(lease.token_hash), input.leaseToken) ||
        Date.parse(String(lease.expires_at)) <= nowMs) {
      throw new AgentRunWorkerError("LEASE_NOT_OWNED", "The worker does not hold a current, unexpired lease for this run.");
    }
    const run = db.prepare("SELECT * FROM agent_runs WHERE id = ?").get(input.runId) as Row | undefined;
    if (!run || String(run.status) !== "running" || !run.started_at) {
      throw new AgentRunWorkerError("RUN_NOT_RUNNING", "Only a running agent run can renew its lease.");
    }
    const assignment = getAgentAssignment(db, String(run.assignment_id));
    if (!assignment) throw new AgentRunWorkerError("ASSIGNMENT_NOT_FOUND", "The run's assignment no longer exists.");
    assertAssignmentCanStart(db, assignment, now, "running");
    const queueEvent = db.prepare(`
      SELECT payload_json FROM agent_run_events
      WHERE run_id = ? AND event_type = 'agent.run.queued'
      ORDER BY sequence ASC LIMIT 1
    `).get(input.runId) as Row | undefined;
    const queuedVersion = queueEvent
      ? (JSON.parse(String(queueEvent.payload_json)) as { assignmentVersion?: number }).assignmentVersion
      : undefined;
    if (queuedVersion !== assignment.version) {
      throw new AgentRunWorkerError("ASSIGNMENT_VERSION_CHANGED", "The approved assignment changed while the run was active.");
    }
    if (isEmergencyStopActive(db, assignment.scope)) {
      throw new AgentRunWorkerError("EMERGENCY_STOP", "The emergency stop blocks lease renewal; the worker must stop.");
    }
    const maximumEnd = Date.parse(String(run.started_at)) + assignment.limits.maxDurationSeconds * 1000;
    if (nowMs >= maximumEnd) throw new AgentRunWorkerError("RUN_DURATION_LIMIT", "The assignment's maximum execution duration has elapsed.");
    const expiresAt = new Date(Math.min(nowMs + input.leaseSeconds * 1000, maximumEnd)).toISOString();
    const update = db.prepare(`
      UPDATE agent_run_leases SET heartbeat_at = ?, expires_at = ?
      WHERE run_id = ? AND worker_id = ? AND token_hash = ? AND released_at IS NULL AND expires_at > ?
    `).run(now, expiresAt, input.runId, input.workerId, digestToken(input.leaseToken).toString("hex"), now);
    if (update.changes !== 1) throw new AgentRunWorkerError("LEASE_LOST", "The lease expired or was replaced before heartbeat was committed.");
    appendLeaseEvent(db, input.runId, input.workerId, "heartbeat", { leaseExpiresAt: expiresAt }, now);
    return { expiresAt };
  });
  return transaction.immediate();
}

/**
 * Ends active execution without declaring success. A worker may only hand off
 * a run for independent verification after its lease and unused budget have
 * been safely released.
 */
export function submitAgentRunForVerification(
  db: Database.Database,
  input: {
    runId: string;
    workerId: string;
    leaseToken: string;
    summary: string;
    evidenceRefs: string[];
  },
  now = new Date().toISOString()
): { runId: string; status: "verifying"; operationId: string; evidenceCount: number } {
  if (!input.runId.trim() || !input.workerId.trim() || input.workerId.length > 128 ||
      !input.leaseToken.trim() || !input.summary.trim() || input.summary.length > 2000 ||
      !Array.isArray(input.evidenceRefs) || input.evidenceRefs.length > 20 ||
      input.evidenceRefs.some(ref => typeof ref !== "string" || !ref.trim() || ref.length > 512) ||
      new Set(input.evidenceRefs).size !== input.evidenceRefs.length) {
    throw new AgentRunWorkerError("INVALID_VERIFICATION_HANDOFF", "The verification handoff requires a bounded summary and unique evidence references.");
  }
  const nowMs = Date.parse(now);
  if (!Number.isFinite(nowMs)) throw new AgentRunWorkerError("INVALID_TIMESTAMP", "The verification handoff timestamp must be valid.");

  const transaction = db.transaction(() => {
    const run = db.prepare("SELECT * FROM agent_runs WHERE id = ?").get(input.runId) as Row | undefined;
    if (!run || String(run.status) !== "running" || !run.started_at) {
      throw new AgentRunWorkerError("RUN_NOT_RUNNING", "Only a running agent run can be submitted for verification.");
    }
    const lease = db.prepare("SELECT * FROM agent_run_leases WHERE run_id = ?").get(input.runId) as Row | undefined;
    if (!lease || lease.released_at !== null ||
        String(lease.worker_id) !== input.workerId ||
        !tokenMatches(String(lease.token_hash), input.leaseToken) ||
        Date.parse(String(lease.expires_at)) <= nowMs) {
      throw new AgentRunWorkerError("LEASE_NOT_OWNED", "The worker must hold the current, unexpired run lease to submit verification evidence.");
    }
    const assignment = getAgentAssignment(db, String(run.assignment_id));
    if (!assignment) throw new AgentRunWorkerError("ASSIGNMENT_NOT_FOUND", "The run's assignment no longer exists.");
    const operation = getOperation(db, assignment.operationId);
    if (!operation || operation.status !== "running") {
      throw new AgentRunWorkerError("OPERATION_NOT_EXECUTABLE", "The linked operation must still be running for verification handoff.");
    }
    assertAssignmentCanStart(db, assignment, now, "running");
    if (hasUncertainAgentToolReceipt(db, input.runId, assignment.operationId)) {
      throw new AgentRunWorkerError(
        "UNCERTAIN_TOOL_RECEIPT",
        "The run has a started or unknown tool receipt; reconcile it before handing the run to independent verification."
      );
    }

    const evidenceDetails: Array<{
      reference: string;
      toolRef: string;
      adapterVersion: string;
      payloadDigest: string;
      outputDigest: string;
      createdAt: string;
      receipt: unknown;
    }> = [];
    for (const reference of input.evidenceRefs) {
      const match = /^sidon:tool-receipt:([0-9a-f-]{36})$/i.exec(reference);
      if (!match) {
        throw new AgentRunWorkerError("EVIDENCE_REFERENCE_INVALID", "Verification evidence must reference a runtime-issued tool receipt.");
      }
      const evidence = db.prepare(`
        SELECT e.*, r.state AS receipt_state, a.outcome AS authorization_outcome
        FROM agent_run_evidence e
        JOIN tool_invocation_receipts r ON r.id = e.receipt_id
        JOIN tool_action_authorizations a ON a.id = r.authorization_id
        WHERE e.receipt_id = ? AND e.run_id = ?
      `).get(match[1], input.runId) as Row | undefined;
      if (!evidence ||
          String(evidence.receipt_state) !== "succeeded" ||
          String(evidence.authorization_outcome) !== "allow" ||
          String(evidence.assignment_id) !== assignment.id ||
          String(evidence.organization_id) !== assignment.scope.organizationId ||
          String(evidence.venture_id) !== assignment.scope.ventureId ||
          (String(evidence.project_id ?? "") || undefined) !== assignment.scope.projectId ||
          !assignment.allowedToolRefs.includes(String(evidence.tool_ref)) ||
          !/^[a-f0-9]{64}$/i.test(String(evidence.payload_digest)) ||
          !/^[a-f0-9]{64}$/i.test(String(evidence.output_digest))) {
        throw new AgentRunWorkerError("EVIDENCE_REFERENCE_UNAVAILABLE", "The evidence receipt is not a successful tool result for this exact run, assignment and scope.");
      }
      evidenceDetails.push({
        reference,
        toolRef: String(evidence.tool_ref),
        adapterVersion: String(evidence.adapter_version),
        payloadDigest: String(evidence.payload_digest),
        outputDigest: String(evidence.output_digest),
        createdAt: String(evidence.created_at),
        receipt: JSON.parse(String(evidence.evidence_json))
      });
    }

    transitionOperation(db, {
      operationId: operation.id,
      expectedVersion: operation.version,
      from: "running",
      to: "verifying",
      actorId: `worker:${input.workerId}`,
      reason: "The agent submitted its bounded evidence package for independent acceptance verification.",
      occurredAt: now
    }, {});

    const update = db.prepare(`
      UPDATE agent_runs
      SET status = 'verifying', updated_at = ?, version = version + 1
      WHERE id = ? AND status = 'running' AND version = ?
    `).run(now, input.runId, Number(run.version));
    if (update.changes !== 1) {
      throw new AgentRunWorkerError("RUN_VERSION_CONFLICT", "The run changed during verification handoff.");
    }

    const reservationGroupId = lease.reservation_group_id ? String(lease.reservation_group_id) : "";
    if (reservationGroupId) {
      releaseBudgetReservation(db, {
        groupId: reservationGroupId,
        actorId: `worker:${input.workerId}`,
        reason: "Release unused run budget when execution is handed to independent verification.",
        occurredAt: now
      });
    }
    const released = db.prepare(`
      UPDATE agent_run_leases SET released_at = ?
      WHERE run_id = ? AND worker_id = ? AND released_at IS NULL
    `).run(now, input.runId, input.workerId);
    if (released.changes !== 1) {
      throw new AgentRunWorkerError("LEASE_LOST", "The worker lease changed during verification handoff.");
    }
    db.prepare(`
      INSERT INTO agent_run_events(id, run_id, assignment_id, event_type, actor_id, payload_json, occurred_at)
      VALUES (?, ?, ?, 'agent.run.verifying', ?, ?, ?)
    `).run(
      randomUUID(), input.runId, String(run.assignment_id), `worker:${input.workerId}`,
      JSON.stringify({
        summary: input.summary,
        evidenceRefs: input.evidenceRefs,
        evidenceDetails,
        evidenceCount: input.evidenceRefs.length,
        leaseReleased: true,
        budgetReservationReleased: Boolean(reservationGroupId),
        verificationRequired: true
      }),
      now
    );
    return {
      runId: input.runId,
      status: "verifying" as const,
      operationId: operation.id,
      evidenceCount: input.evidenceRefs.length
    };
  });
  return transaction.immediate();
}

/**
 * Records an independent founder/human acceptance decision for a run in
 * verifying state. Agent-generated claims cannot verify their own work.
 */
export function recordAgentRunVerification(
  db: Database.Database,
  input: {
    runId: string;
    verifierType: "founder" | "human";
    verifierId: string;
    decision: "approve" | "reject";
    summary: string;
    reportRef: string;
    criteriaResults: Array<{
      criterionId: string;
      passed: boolean;
      evidenceRefs: string[];
    }>;
  },
  now = new Date().toISOString()
): { runId: string; status: "completed" | "failed"; operationId: string } {
  if (!input.runId.trim() || !input.verifierId.trim() || input.verifierId.length > 128 ||
      !input.summary.trim() || input.summary.length > 2000 ||
      !input.reportRef.trim() || input.reportRef.length > 512 ||
      !Array.isArray(input.criteriaResults) || input.criteriaResults.length < 1 ||
      input.criteriaResults.length > 100 ||
      input.criteriaResults.some(result =>
        !result.criterionId.trim() || result.criterionId.length > 128 ||
        typeof result.passed !== "boolean" ||
        !Array.isArray(result.evidenceRefs) || result.evidenceRefs.length > 20 ||
        result.evidenceRefs.some(ref => typeof ref !== "string" || !ref.trim() || ref.length > 512)
      ) ||
      new Set(input.criteriaResults.map(result => result.criterionId)).size !== input.criteriaResults.length) {
    throw new AgentRunWorkerError("INVALID_VERIFICATION_DECISION", "The verification decision requires bounded, unique criterion results and a report reference.");
  }
  if (!Number.isFinite(Date.parse(now))) {
    throw new AgentRunWorkerError("INVALID_TIMESTAMP", "The verification decision timestamp must be valid.");
  }

  const transaction = db.transaction(() => {
    const run = db.prepare("SELECT * FROM agent_runs WHERE id = ?").get(input.runId) as Row | undefined;
    if (!run || String(run.status) !== "verifying") {
      throw new AgentRunWorkerError("RUN_NOT_VERIFYING", "Only a run awaiting independent verification can receive a verification decision.");
    }
    const assignment = getAgentAssignment(db, String(run.assignment_id));
    if (!assignment) throw new AgentRunWorkerError("ASSIGNMENT_NOT_FOUND", "The run's assignment no longer exists.");
    if (input.verifierId === assignment.agentId) {
      throw new AgentRunWorkerError("INDEPENDENT_VERIFIER_REQUIRED", "The assigned agent cannot verify its own work.");
    }
    if (String(run.organization_id) !== assignment.scope.organizationId ||
        String(run.venture_id) !== assignment.scope.ventureId ||
        (String(run.project_id ?? "") || undefined) !== assignment.scope.projectId) {
      throw new AgentRunWorkerError("RUN_SCOPE_MISMATCH", "The verification request does not match the assignment's exact scope.");
    }
    const operation = getOperation(db, assignment.operationId);
    if (!operation || operation.status !== "verifying" ||
        operation.scope.organizationId !== assignment.scope.organizationId ||
        operation.scope.ventureId !== assignment.scope.ventureId ||
        (operation.scope.projectId ?? null) !== (assignment.scope.projectId ?? null)) {
      throw new AgentRunWorkerError("OPERATION_NOT_VERIFYING", "The linked operation must be awaiting verification in the same project scope.");
    }

    const handoffEvent = db.prepare(`
      SELECT payload_json FROM agent_run_events
      WHERE run_id = ? AND event_type = 'agent.run.verifying'
      ORDER BY sequence DESC LIMIT 1
    `).get(input.runId) as Row | undefined;
    if (!handoffEvent) {
      throw new AgentRunWorkerError("VERIFICATION_EVIDENCE_MISSING", "The run has no durable verification handoff.");
    }
    const handoffPayload = JSON.parse(String(handoffEvent.payload_json)) as { evidenceRefs?: unknown };
    const submittedEvidence = new Set(
      Array.isArray(handoffPayload.evidenceRefs)
        ? handoffPayload.evidenceRefs.filter((reference): reference is string => typeof reference === "string")
        : []
    );
    for (const reference of submittedEvidence) {
      const match = /^sidon:tool-receipt:([0-9a-f-]{36})$/i.exec(reference);
      if (!match) {
        throw new AgentRunWorkerError("EVIDENCE_REFERENCE_INVALID", "The verification handoff contains evidence that is not a runtime-issued tool receipt.");
      }
      const evidence = db.prepare(`
        SELECT e.*, r.state AS receipt_state, a.outcome AS authorization_outcome
        FROM agent_run_evidence e
        JOIN tool_invocation_receipts r ON r.id = e.receipt_id
        JOIN tool_action_authorizations a ON a.id = r.authorization_id
        WHERE e.receipt_id = ? AND e.run_id = ?
      `).get(match[1], input.runId) as Row | undefined;
      if (!evidence ||
          String(evidence.receipt_state) !== "succeeded" ||
          String(evidence.authorization_outcome) !== "allow" ||
          String(evidence.assignment_id) !== assignment.id ||
          String(evidence.organization_id) !== assignment.scope.organizationId ||
          String(evidence.venture_id) !== assignment.scope.ventureId ||
          (String(evidence.project_id ?? "") || undefined) !== assignment.scope.projectId ||
          !assignment.allowedToolRefs.includes(String(evidence.tool_ref)) ||
          !/^[a-f0-9]{64}$/i.test(String(evidence.payload_digest)) ||
          !/^[a-f0-9]{64}$/i.test(String(evidence.output_digest))) {
        throw new AgentRunWorkerError("EVIDENCE_REFERENCE_UNAVAILABLE", "The verification handoff contains a receipt that is not a successful tool result for this exact run, assignment and scope.");
      }
    }
    if (input.criteriaResults.some(result => result.evidenceRefs.some(reference => !submittedEvidence.has(reference)))) {
      throw new AgentRunWorkerError("VERIFICATION_EVIDENCE_NOT_SUBMITTED", "A criterion cannot cite evidence that was not included in the run's verification handoff.");
    }

    const expected = new Set(assignment.acceptanceCriteria.map(criterion => criterion.id));
    const supplied = new Set(input.criteriaResults.map(result => result.criterionId));
    if (expected.size !== supplied.size || [...expected].some(id => !supplied.has(id))) {
      throw new AgentRunWorkerError("VERIFICATION_CRITERIA_MISMATCH", "Verification must provide exactly one result for every approved acceptance criterion.");
    }
    const results = new Map(input.criteriaResults.map(result => [result.criterionId, result]));
    const mandatoryPassed = assignment.acceptanceCriteria
      .filter(criterion => criterion.mandatory)
      .every(criterion => results.get(criterion.id)?.passed === true);
    if (input.decision === "approve" && !mandatoryPassed) {
      throw new AgentRunWorkerError("MANDATORY_CRITERIA_FAILED", "A run cannot be approved while any mandatory acceptance criterion has failed.");
    }
    if (input.decision === "reject" && mandatoryPassed) {
      throw new AgentRunWorkerError("REJECTION_REQUIRES_FINDING", "A rejected run must document at least one failed mandatory acceptance criterion.");
    }

    const passed = input.decision === "approve";
    transitionOperation(db, {
      operationId: operation.id,
      expectedVersion: operation.version,
      from: "verifying",
      to: passed ? "completed" : "failed",
      actorId: input.verifierId,
      reason: input.summary,
      occurredAt: now
    }, passed ? { mandatoryCriteriaPassed: true, verificationSatisfied: true } : {});

    const targetStatus = passed ? "completed" : "failed";
    const update = db.prepare(`
      UPDATE agent_runs
      SET status = ?, finished_at = ?, updated_at = ?, version = version + 1
      WHERE id = ? AND status = 'verifying' AND version = ?
    `).run(targetStatus, now, now, input.runId, Number(run.version));
    if (update.changes !== 1) {
      throw new AgentRunWorkerError("RUN_VERSION_CONFLICT", "The run changed during independent verification.");
    }

    db.prepare(`
      INSERT INTO agent_run_events(id, run_id, assignment_id, event_type, actor_id, payload_json, occurred_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      randomUUID(), input.runId, String(run.assignment_id),
      passed ? "agent.run.verification_passed" : "agent.run.verification_failed",
      input.verifierId,
      JSON.stringify({
        verifierType: input.verifierType,
        decision: input.decision,
        summary: input.summary,
        reportRef: input.reportRef,
        criteriaResults: input.criteriaResults,
        mandatoryCriteriaPassed: mandatoryPassed
      }),
      now
    );
    return { runId: input.runId, status: targetStatus as "completed" | "failed", operationId: operation.id };
  });
  return transaction.immediate();
}

/**
 * Stops a currently leased run without retrying it. The operation is blocked
 * for founder review because a tool may have had an uncertain external outcome.
 */
export function interruptAgentRunLease(
  db: Database.Database,
  input: {
    runId: string;
    workerId: string;
    leaseToken: string;
    reason: string;
  },
  now = new Date().toISOString()
): AgentRunRecord {
  if (!input.reason.trim() || input.reason.length > 1000) {
    throw new AgentRunWorkerError("INVALID_INTERRUPTION_REASON", "A bounded interruption reason is required.");
  }
  const nowMs = Date.parse(now);
  if (!Number.isFinite(nowMs)) throw new AgentRunWorkerError("INVALID_TIMESTAMP", "The interruption timestamp must be valid.");
  const transaction = db.transaction(() => {
    const lease = db.prepare("SELECT * FROM agent_run_leases WHERE run_id = ?").get(input.runId) as Row | undefined;
    if (!lease || lease.released_at !== null ||
        String(lease.worker_id) !== input.workerId ||
        Date.parse(String(lease.expires_at)) <= nowMs ||
        !tokenMatches(String(lease.token_hash), input.leaseToken)) {
      throw new AgentRunWorkerError("LEASE_NOT_OWNED", "Only the current worker holding an unexpired run lease can interrupt it.");
    }
    const run = db.prepare("SELECT * FROM agent_runs WHERE id = ?").get(input.runId) as Row | undefined;
    if (!run || String(run.status) !== "running" || !run.started_at) {
      throw new AgentRunWorkerError("RUN_NOT_RUNNING", "Only a running agent run can be interrupted.");
    }
    const assignment = getAgentAssignment(db, String(run.assignment_id));
    if (!assignment) throw new AgentRunWorkerError("ASSIGNMENT_NOT_FOUND", "The run's assignment no longer exists.");
    const cancellation = db.prepare("SELECT requested_by, reason FROM agent_run_cancellation_requests WHERE run_id = ?").get(input.runId) as Row | undefined;
    const terminalStatus = cancellation ? "cancelled" : "interrupted";
    const operation = getOperation(db, assignment.operationId);
    if (operation?.status === "running") {
      transitionOperation(db, {
        operationId: operation.id,
        expectedVersion: operation.version,
        from: "running",
        to: "blocked",
        actorId: `worker:${input.workerId}`,
        reason: cancellation ? "Agent execution was cancelled at the founder request; reconcile any uncertain tool receipts before continuing." : "Agent execution was interrupted; founder reconciliation is required before continuing.",
        occurredAt: now
      }, {});
    }
    const reservationGroupId = lease.reservation_group_id ? String(lease.reservation_group_id) : "";
    const reservationHeldForReconciliation = Boolean(reservationGroupId) &&
      hasUncertainAgentToolReceipt(db, input.runId, assignment.operationId);
    if (reservationGroupId && !reservationHeldForReconciliation) {
      releaseBudgetReservation(db, {
        groupId: reservationGroupId,
        actorId: `worker:${input.workerId}`,
        reason: "Release unused reservation after conservative agent run interruption.",
        occurredAt: now
      });
    }
    const update = db.prepare(`
      UPDATE agent_runs SET status = ?, finished_at = ?, updated_at = ?, version = version + 1
      WHERE id = ? AND status = 'running' AND version = ?
    `).run(terminalStatus, now, now, input.runId, Number(run.version));
    if (update.changes !== 1) {
      throw new AgentRunWorkerError("RUN_VERSION_CONFLICT", "The run changed before interruption was committed.");
    }
    const released = db.prepare(`
      UPDATE agent_run_leases SET released_at = ?
      WHERE run_id = ? AND worker_id = ? AND token_hash = ? AND released_at IS NULL
    `).run(now, input.runId, input.workerId, String(lease.token_hash));
    if (released.changes !== 1) {
      throw new AgentRunWorkerError("LEASE_LOST", "The worker lease changed before interruption was committed.");
    }
    appendLeaseEvent(db, input.runId, input.workerId, "recovered", {
      reason: input.reason,
      reservationReleased: Boolean(reservationGroupId) && !reservationHeldForReconciliation,
      reservationHeldForReconciliation,
      retryAutomatically: false
    }, now);
    db.prepare(`
      INSERT INTO agent_run_events(id, run_id, assignment_id, event_type, actor_id, payload_json, occurred_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      randomUUID(), input.runId, String(run.assignment_id), cancellation ? "agent.run.cancelled" : "agent.run.interrupted", `worker:${input.workerId}`,
      JSON.stringify({
        reason: cancellation ? String(cancellation.reason) : input.reason,
        requestedBy: cancellation ? String(cancellation.requested_by) : undefined,
        operationBlocked: operation?.status === "running",
        reservationReleased: Boolean(reservationGroupId) && !reservationHeldForReconciliation,
        reservationHeldForReconciliation,
        retryAutomatically: false
      }),
      now
    );
    const updated = db.prepare("SELECT * FROM agent_runs WHERE id = ?").get(input.runId) as Row;
    return agentRunRecordSchema.parse({
      id: String(updated.id),
      scope: {
        organizationId: String(updated.organization_id),
        ventureId: String(updated.venture_id),
        ...(updated.project_id ? { projectId: String(updated.project_id) } : {})
      },
      assignmentId: String(updated.assignment_id),
      taskType: String(updated.task_type ?? "planning"),
      ...(updated.model_profile_id ? { modelProfileId: String(updated.model_profile_id) } : {}),
      ...(updated.model_profile_version === null || updated.model_profile_version === undefined ? {} : { modelProfileVersion: Number(updated.model_profile_version) }),
      attempt: Number(updated.attempt),
      status: terminalStatus,
      createdAt: String(updated.created_at),
      updatedAt: String(updated.updated_at),
      startedAt: String(updated.started_at),
      finishedAt: String(updated.finished_at),
      version: Number(updated.version)
    });
  });
  return transaction.immediate();
}

export function recoverExpiredAgentRunLease(
  db: Database.Database,
  runId: string,
  now = new Date().toISOString()
): { recovered: boolean; run?: AgentRunRecord } {
  const nowMs = Date.parse(now);
  if (!Number.isFinite(nowMs)) throw new AgentRunWorkerError("INVALID_TIMESTAMP", "The recovery timestamp must be a valid ISO timestamp.");
  const transaction = db.transaction(() => {
    const lease = db.prepare("SELECT * FROM agent_run_leases WHERE run_id = ?").get(runId) as Row | undefined;
    if (!lease || lease.released_at !== null || Date.parse(String(lease.expires_at)) > nowMs) {
      return { recovered: false as const };
    }
    const runRow = db.prepare("SELECT * FROM agent_runs WHERE id = ?").get(runId) as Row | undefined;
    if (!runRow || String(runRow.status) !== "running") {
      throw new AgentRunWorkerError("RUN_STATE_INVALID", "An expired lease must belong to a running run.");
    }
    const assignment = getAgentAssignment(db, String(runRow.assignment_id));
    if (!assignment) {
      throw new AgentRunWorkerError("ASSIGNMENT_NOT_FOUND", "The interrupted run's assignment no longer exists.");
    }
    const operation = getOperation(db, assignment.operationId);
    if (!operation || operation.status !== "running") {
      throw new AgentRunWorkerError("OPERATION_NOT_EXECUTABLE", "The interrupted run's operation must still be running for recovery.");
    }
    transitionOperation(db, {
      operationId: operation.id,
      expectedVersion: operation.version,
      from: "running",
      to: "blocked",
      actorId: "system:agent-run-recovery",
      reason: "The worker lease expired; execution is interrupted and requires reconciliation before the operation can resume.",
      occurredAt: now
    }, {});
    const reservationGroupId = lease.reservation_group_id ? String(lease.reservation_group_id) : undefined;
    const reservationHeldForReconciliation = Boolean(reservationGroupId) &&
      hasUncertainAgentToolReceipt(db, runId, assignment.operationId);
    if (reservationGroupId && !reservationHeldForReconciliation) {
      releaseBudgetReservation(db, {
        groupId: reservationGroupId,
        actorId: "system:agent-run-recovery",
        reason: "Release unused reservation after an expired worker lease; execution is interrupted for founder review.",
        occurredAt: now
      });
    }
    const update = db.prepare(`
      UPDATE agent_runs SET status = 'interrupted', finished_at = ?, updated_at = ?, version = version + 1
      WHERE id = ? AND status = 'running' AND version = ?
    `).run(now, now, runId, Number(runRow.version));
    if (update.changes !== 1) throw new AgentRunWorkerError("RUN_VERSION_CONFLICT", "The run changed during lease recovery.");
    db.prepare("UPDATE agent_run_leases SET released_at = ? WHERE run_id = ? AND released_at IS NULL")
      .run(now, runId);
    const workerId = String(lease.worker_id);
    appendLeaseEvent(db, runId, workerId, "expired", {
      reservationReleased: Boolean(reservationGroupId) && !reservationHeldForReconciliation,
      reservationHeldForReconciliation
    }, now);
    appendLeaseEvent(db, runId, workerId, "recovered", {
      outcome: "interrupted",
      retryAutomatically: false,
      reason: "The worker lease expired. Automatic retry is disabled until side-effect receipts and reconciliation are implemented."
    }, now);
    db.prepare(`
      INSERT INTO agent_run_events(id, run_id, assignment_id, event_type, actor_id, payload_json, occurred_at)
      VALUES (?, ?, ?, 'agent.run.interrupted', ?, ?, ?)
    `).run(randomUUID(), runId, String(runRow.assignment_id), "system:agent-run-recovery", JSON.stringify({
      reason: "Worker lease expired",
      reservationReleased: Boolean(reservationGroupId) && !reservationHeldForReconciliation,
      reservationHeldForReconciliation,
      retryAutomatically: false
    }), now);
    const updated = db.prepare("SELECT * FROM agent_runs WHERE id = ?").get(runId) as Row;
    return {
      recovered: true as const,
      run: {
        id: String(updated.id),
        scope: {
          organizationId: String(updated.organization_id),
          ventureId: String(updated.venture_id),
          ...(updated.project_id ? { projectId: String(updated.project_id) } : {})
        },
        assignmentId: String(updated.assignment_id),
        attempt: Number(updated.attempt),
        status: "interrupted" as const,
        createdAt: String(updated.created_at),
        updatedAt: String(updated.updated_at),
        startedAt: String(updated.started_at),
        finishedAt: String(updated.finished_at),
        version: Number(updated.version)
      }
    };
  });
  return transaction.immediate();
}


export type AgentRunRecoverySweepResult = {
  scanned: number;
  recoveredRunIds: string[];
  failed: Array<{ runId: string; code: string }>;
};

/**
 * Reconciles a bounded batch of expired leases. Recovery is conservative:
 * uncertain tool receipts retain their reservation and every recovered run
 * is interrupted for founder reconciliation rather than automatically retried.
 */
export function recoverExpiredAgentRunLeases(
  db: Database.Database,
  limit = 20,
  now = new Date().toISOString()
): AgentRunRecoverySweepResult {
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new AgentRunWorkerError("INVALID_RECOVERY_BATCH_SIZE", "Lease recovery batches must be between 1 and 100 runs.");
  }
  if (!Number.isFinite(Date.parse(now))) {
    throw new AgentRunWorkerError("INVALID_TIMESTAMP", "The recovery timestamp must be a valid ISO timestamp.");
  }

  const expired = db.prepare(`
    SELECT run_id
    FROM agent_run_leases
    WHERE released_at IS NULL AND expires_at <= ?
    ORDER BY expires_at ASC, run_id ASC
    LIMIT ?
  `).all(now, limit) as Array<{ run_id: string }>;

  const recoveredRunIds: string[] = [];
  const failed: Array<{ runId: string; code: string }> = [];
  for (const row of expired) {
    const runId = String(row.run_id);
    try {
      const result = recoverExpiredAgentRunLease(db, runId, now);
      if (result.recovered) recoveredRunIds.push(runId);
    } catch (error) {
      failed.push({
        runId,
        code: error instanceof AgentRunWorkerError ? error.code : "LEASE_RECOVERY_FAILED"
      });
    }
  }

  return { scanned: expired.length, recoveredRunIds, failed };
}
