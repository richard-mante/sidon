import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import {
  agentRunCreateCommandSchema,
  agentRunListCommandSchema,
  agentRunRecordSchema,
  type AgentRunRecord
} from "@sidon/contracts";
import { isEmergencyStopActive } from "./control-store.js";
import { getAgentAssignment, AgentExecutionError } from "./agent-execution-store.js";
import { getAgentProfile } from "./agent-registry.js";
import { resolveAgentModelProfile } from "./model-hub-store.js";

type Row = Record<string, unknown>;
export type AgentRunEvent = {
  id: string;
  runId: string;
  assignmentId: string;
  eventType: string;
  actorId: string;
  payload: unknown;
  occurredAt: string;
};

export function migrateAgentRunModelRouting(db: Database.Database): void {
  const columns = new Set((db.pragma("table_info(agent_runs)") as Array<{ name: string }>).map(column => column.name));
  if (!columns.has("task_type")) db.exec("ALTER TABLE agent_runs ADD COLUMN task_type TEXT NOT NULL DEFAULT 'planning'");
  if (!columns.has("model_profile_id")) db.exec("ALTER TABLE agent_runs ADD COLUMN model_profile_id TEXT");
  if (!columns.has("model_profile_version")) db.exec("ALTER TABLE agent_runs ADD COLUMN model_profile_version INTEGER");
}

export function initializeAgentRunStore(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS agent_runs (
      id TEXT PRIMARY KEY,
      assignment_id TEXT NOT NULL REFERENCES agent_assignments(id),
      organization_id TEXT NOT NULL,
      venture_id TEXT NOT NULL,
      project_id TEXT,
      attempt INTEGER NOT NULL CHECK(attempt >= 1),
      status TEXT NOT NULL CHECK(status IN ('queued', 'starting', 'running', 'awaiting_approval', 'blocked', 'verifying', 'completed', 'failed', 'cancelled', 'interrupted')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      started_at TEXT,
      finished_at TEXT,
      version INTEGER NOT NULL CHECK(version >= 1),
      idempotency_key TEXT NOT NULL,
      UNIQUE(assignment_id, attempt),
      UNIQUE(assignment_id, idempotency_key)
    );
    CREATE INDEX IF NOT EXISTS agent_runs_scope_idx
      ON agent_runs(organization_id, venture_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS agent_runs_assignment_idx
      ON agent_runs(assignment_id, attempt DESC);
    CREATE TABLE IF NOT EXISTS agent_run_events (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      run_id TEXT NOT NULL REFERENCES agent_runs(id),
      assignment_id TEXT NOT NULL REFERENCES agent_assignments(id),
      event_type TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      occurred_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS agent_run_events_idx
      ON agent_run_events(run_id, sequence);
    CREATE TRIGGER IF NOT EXISTS agent_run_events_no_update
      BEFORE UPDATE ON agent_run_events BEGIN
        SELECT RAISE(ABORT, 'agent run events are append-only');
      END;
    CREATE TRIGGER IF NOT EXISTS agent_run_events_no_delete
      BEFORE DELETE ON agent_run_events BEGIN
        SELECT RAISE(ABORT, 'agent run events are append-only');
      END;
  `);
}

function mapRun(row: Row): AgentRunRecord {
  return agentRunRecordSchema.parse({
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
}

function appendRunEvent(
  db: Database.Database,
  runId: string,
  assignmentId: string,
  eventType: string,
  actorId: string,
  payload: unknown,
  occurredAt: string
): void {
  db.prepare(`
    INSERT INTO agent_run_events(id, run_id, assignment_id, event_type, actor_id, payload_json, occurred_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(randomUUID(), runId, assignmentId, eventType, actorId, JSON.stringify(payload), occurredAt);
}

/**
 * Creates a durable queue entry for an approved assignment.
 * This does not reserve budget, start a worker or authorize tool execution.
 * The runtime worker must reserve budget and obtain a trusted execution lease
 * before any model or tool activity can begin.
 */
export function createAgentRun(
  db: Database.Database,
  inputValue: unknown,
  actor: { type: "founder" | "human" | "agent" | "system"; id: string },
  now = new Date().toISOString()
): { run: AgentRunRecord; replayed: boolean } {
  const input = agentRunCreateCommandSchema.parse(inputValue);
  const transaction = db.transaction(() => {
    const assignment = getAgentAssignment(db, input.assignmentId);
    if (!assignment ||
        assignment.scope.organizationId !== input.scope.organizationId ||
        assignment.scope.ventureId !== input.scope.ventureId ||
        (assignment.scope.projectId ?? null) !== (input.scope.projectId ?? null)) {
      throw new AgentExecutionError("ASSIGNMENT_NOT_FOUND", "The approved assignment does not exist in this venture.");
    }

    if (assignment.status !== "approved" || !assignment.approvedAt || !assignment.approvedBy) {
      throw new AgentExecutionError("ASSIGNMENT_NOT_APPROVED", "A founder-approved assignment is required before a run can be queued.");
    }
    if (actor.type !== "founder" || actor.id !== assignment.approvedBy) {
      throw new AgentExecutionError("RUN_CREATION_UNAUTHORIZED", "Only the founder who approved this assignment may queue its first run.");
    }

    const existing = db.prepare(
      "SELECT * FROM agent_runs WHERE assignment_id = ? AND idempotency_key = ?"
    ).get(input.assignmentId, input.idempotencyKey) as Row | undefined;
    if (existing) {
      const replay = mapRun(existing);
      if (replay.taskType !== input.taskType) {
        throw new AgentExecutionError("RUN_IDEMPOTENCY_CONFLICT", "This run idempotency key was reused with a different task type.");
      }
      return { run: replay, replayed: true };
    }

    const registeredAgent = getAgentProfile(db, assignment.agentId, assignment.profileVersion);
    if (!registeredAgent || registeredAgent.currentLifecycle !== "active") {
      throw new AgentExecutionError("AGENT_NOT_ACTIVE", "Only a currently active agent can receive a new run.");
    }
    const modelHubAvailable = Boolean(db.prepare(
      "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'agent_model_task_assignments'"
    ).get());
    const modelProfile = modelHubAvailable ? resolveAgentModelProfile(db, {
      scope: { organizationId: assignment.scope.organizationId, ventureId: assignment.scope.ventureId, agentId: assignment.agentId },
      taskType: input.taskType
    }) : null;
    if (isEmergencyStopActive(db, input.scope)) {
      throw new AgentExecutionError("EMERGENCY_STOP", "The organization or venture emergency stop blocks new agent runs.");
    }

    const countRow = db.prepare(
      "SELECT COUNT(*) AS count FROM agent_runs WHERE assignment_id = ?"
    ).get(input.assignmentId) as Row;
    const attempt = Number(countRow.count) + 1;
    if (attempt > assignment.limits.maxAttempts) {
      throw new AgentExecutionError("ATTEMPT_LIMIT_REACHED", "The assignment has reached its maximum number of run attempts.");
    }

    const id = randomUUID();

    const run = agentRunRecordSchema.parse({
      id,
      scope: input.scope,
      assignmentId: assignment.id,
      taskType: input.taskType,
      ...(modelProfile ? { modelProfileId: modelProfile.id, modelProfileVersion: modelProfile.version } : {}),
      attempt,
      status: "queued",
      createdAt: now,
      updatedAt: now,
      version: 1
    });
    db.prepare(`
      INSERT INTO agent_runs(
        id, assignment_id, organization_id, venture_id, project_id, task_type,
        model_profile_id, model_profile_version, attempt, status,
        created_at, updated_at, started_at, finished_at, version, idempotency_key
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', ?, ?, NULL, NULL, 1, ?)
    `).run(
      id, assignment.id, input.scope.organizationId, input.scope.ventureId,
      input.scope.projectId ?? null, input.taskType, modelProfile?.id ?? null,
      modelProfile?.version ?? null, attempt, now, now, input.idempotencyKey
    );
    appendRunEvent(db, id, assignment.id, "agent.run.queued", actor.id, {
      attempt,
      assignmentVersion: assignment.version,
      budgetLimit: assignment.limits.maxCost,
      budgetReservation: "pending",
      modelRouting: {
        taskType: input.taskType,
        profileId: modelProfile?.id ?? null,
        profileVersion: modelProfile?.version ?? null
      },
      reason: "Run queued; execution awaits worker-side budget reservation and a trusted lease."
    }, now);
    return { run, replayed: false };
  });
  return transaction();
}

export function listAgentRuns(db: Database.Database, inputValue: unknown): AgentRunRecord[] {
  const input = agentRunListCommandSchema.parse(inputValue);
  const clauses = ["organization_id = ?", "venture_id = ?"];
  const values: Array<string | number> = [input.scope.organizationId, input.scope.ventureId];
  if (input.scope.projectId) { clauses.push("project_id = ?"); values.push(input.scope.projectId); }
  if (input.assignmentId) { clauses.push("assignment_id = ?"); values.push(input.assignmentId); }
  values.push(input.limit);
  const rows = db.prepare(
    `SELECT * FROM agent_runs WHERE ${clauses.join(" AND ")} ORDER BY created_at DESC, attempt DESC LIMIT ?`
  ).all(...values) as Row[];
  return rows.map(mapRun);
}

/** Returns a bounded oldest-first view of queued work for trusted workers. */
export function listQueuedAgentRuns(
  db: Database.Database,
  limit = 10,
  filters: {
    taskTypes?: AgentRunRecord["taskType"][];
    requirePinnedModelProfile?: boolean;
  } = {}
): AgentRunRecord[] {
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new Error("Queued agent run limits must be between 1 and 100.");
  }
  if (filters.taskTypes && filters.taskTypes.length === 0) return [];
  const clauses = ["status = 'queued'"];
  const values: Array<string | number> = [];
  if (filters.taskTypes) {
    clauses.push(`task_type IN (${filters.taskTypes.map(() => "?").join(", ")})`);
    values.push(...filters.taskTypes);
  }
  if (filters.requirePinnedModelProfile) {
    clauses.push("model_profile_id IS NOT NULL AND model_profile_version IS NOT NULL");
  }
  values.push(limit);
  const rows = db.prepare(
    `SELECT * FROM agent_runs WHERE ${clauses.join(" AND ")} ORDER BY created_at ASC, rowid ASC LIMIT ?`
  ).all(...values) as Row[];
  return rows.map(mapRun);
}

export function getAgentRun(db: Database.Database, runId: string): AgentRunRecord | null {
  const row = db.prepare("SELECT * FROM agent_runs WHERE id = ?").get(runId) as Row | undefined;
  return row ? mapRun(row) : null;
}

export function listAgentRunEvents(db: Database.Database, runId: string): AgentRunEvent[] {
  const rows = db.prepare(
    "SELECT * FROM agent_run_events WHERE run_id = ? ORDER BY sequence"
  ).all(runId) as Row[];
  return rows.map(row => ({
    id: String(row.id),
    runId: String(row.run_id),
    assignmentId: String(row.assignment_id),
    eventType: String(row.event_type),
    actorId: String(row.actor_id),
    payload: JSON.parse(String(row.payload_json)),
    occurredAt: String(row.occurred_at)
  }));
}
