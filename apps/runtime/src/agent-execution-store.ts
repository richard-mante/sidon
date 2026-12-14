import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import {
  agentAssignmentCreateCommandSchema,
  agentAssignmentDecisionCommandSchema,
  agentAssignmentListCommandSchema,
  agentAssignmentRecordSchema,
  type AgentAssignmentCreateCommand,
  type AgentAssignmentRecord
} from "@sidon/contracts";
import { evaluateAssignmentTransition } from "@sidon/domain";
import { getAgentProfile } from "./agent-registry.js";
import { getOperation } from "./operation-store.js";

type Row = Record<string, unknown>;
type AssignmentEvent = { id: string; assignmentId: string; eventType: string; actorId: string; payload: unknown; occurredAt: string };

export class AgentExecutionError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "AgentExecutionError";
  }
}

export function initializeAgentExecutionStore(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS agent_assignments (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL,
      venture_id TEXT NOT NULL,
      project_id TEXT,
      operation_id TEXT NOT NULL REFERENCES operations(id),
      agent_id TEXT NOT NULL,
      profile_version INTEGER NOT NULL,
      objective TEXT NOT NULL,
      input_refs_json TEXT NOT NULL,
      depends_on_assignment_ids_json TEXT NOT NULL,
      acceptance_criteria_json TEXT NOT NULL,
      allowed_tool_refs_json TEXT NOT NULL,
      permission_grant_refs_json TEXT NOT NULL,
      budget_policy_ref TEXT,
      limits_json TEXT NOT NULL,
      status TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      version INTEGER NOT NULL CHECK(version >= 1),
      approved_by TEXT,
      approved_at TEXT,
      idempotency_key TEXT NOT NULL,
      UNIQUE(organization_id, idempotency_key)
    );
    CREATE INDEX IF NOT EXISTS agent_assignments_scope_idx
      ON agent_assignments(organization_id, venture_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS agent_assignments_operation_idx
      ON agent_assignments(operation_id, created_at DESC);
    CREATE TABLE IF NOT EXISTS agent_assignment_events (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      assignment_id TEXT NOT NULL REFERENCES agent_assignments(id),
      event_type TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      occurred_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS agent_assignment_events_idx
      ON agent_assignment_events(assignment_id, sequence);
    CREATE TRIGGER IF NOT EXISTS agent_assignment_events_no_update
      BEFORE UPDATE ON agent_assignment_events BEGIN
        SELECT RAISE(ABORT, 'agent assignment events are append-only');
      END;
    CREATE TRIGGER IF NOT EXISTS agent_assignment_events_no_delete
      BEFORE DELETE ON agent_assignment_events BEGIN
        SELECT RAISE(ABORT, 'agent assignment events are append-only');
      END;
  `);
}

function mapAssignment(row: Row): AgentAssignmentRecord {
  return agentAssignmentRecordSchema.parse({
    id: String(row.id),
    scope: {
      organizationId: String(row.organization_id),
      ventureId: String(row.venture_id),
      ...(row.project_id ? { projectId: String(row.project_id) } : {})
    },
    operationId: String(row.operation_id),
    agentId: String(row.agent_id),
    profileVersion: Number(row.profile_version),
    objective: String(row.objective),
    inputRefs: JSON.parse(String(row.input_refs_json)),
    dependsOnAssignmentIds: JSON.parse(String(row.depends_on_assignment_ids_json)),
    acceptanceCriteria: JSON.parse(String(row.acceptance_criteria_json)),
    allowedToolRefs: JSON.parse(String(row.allowed_tool_refs_json)),
    permissionGrantRefs: JSON.parse(String(row.permission_grant_refs_json)),
    ...(row.budget_policy_ref ? { budgetPolicyRef: String(row.budget_policy_ref) } : {}),
    limits: JSON.parse(String(row.limits_json)),
    status: String(row.status),
    createdBy: String(row.created_by),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    version: Number(row.version),
    ...(row.approved_by ? { approvedBy: String(row.approved_by) } : {}),
    ...(row.approved_at ? { approvedAt: String(row.approved_at) } : {})
  });
}

function appendEvent(db: Database.Database, assignmentId: string, eventType: string, actorId: string, payload: unknown, occurredAt: string): void {
  db.prepare(`
    INSERT INTO agent_assignment_events(id, assignment_id, event_type, actor_id, payload_json, occurred_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(randomUUID(), assignmentId, eventType, actorId, JSON.stringify(payload), occurredAt);
}

function sameInput(existing: AgentAssignmentRecord, input: AgentAssignmentCreateCommand): boolean {
  const normalized = (value: AgentAssignmentRecord | AgentAssignmentCreateCommand) => JSON.stringify({
    scope: value.scope,
    operationId: value.operationId,
    agentId: value.agentId,
    profileVersion: value.profileVersion,
    objective: value.objective,
    inputRefs: value.inputRefs,
    dependsOnAssignmentIds: value.dependsOnAssignmentIds,
    acceptanceCriteria: value.acceptanceCriteria,
    allowedToolRefs: value.allowedToolRefs,
    permissionGrantRefs: value.permissionGrantRefs,
    budgetPolicyRef: value.budgetPolicyRef ?? null,
    limits: value.limits
  });
  return normalized(existing) === normalized(input);
}

export function createAgentAssignment(
  db: Database.Database,
  inputValue: unknown,
  actorId: string,
  now = new Date().toISOString()
): { assignment: AgentAssignmentRecord; replayed: boolean } {
  const input = agentAssignmentCreateCommandSchema.parse(inputValue);
  const transaction = db.transaction(() => {
    const existing = db.prepare("SELECT * FROM agent_assignments WHERE organization_id = ? AND idempotency_key = ?")
      .get(input.scope.organizationId, input.idempotencyKey) as Row | undefined;
    if (existing) {
      const assignment = mapAssignment(existing);
      if (!sameInput(assignment, input)) throw new AgentExecutionError("IDEMPOTENCY_CONFLICT", "This assignment idempotency key was reused with different input.");
      return { assignment, replayed: true };
    }

    if (input.scope.projectId) {
      const project = db.prepare(
        "SELECT organization_id, venture_id, status FROM projects WHERE id = ?"
      ).get(input.scope.projectId) as Row | undefined;
      if (!project ||
          String(project.organization_id) !== input.scope.organizationId ||
          String(project.venture_id) !== input.scope.ventureId ||
          String(project.status) !== "active") {
        throw new AgentExecutionError(
          "PROJECT_SCOPE_UNAVAILABLE",
          "A project-scoped assignment must reference an active project in the same organization and venture."
        );
      }
    }

    const operation = getOperation(db, input.operationId);
    if (!operation) throw new AgentExecutionError("OPERATION_NOT_FOUND", "The linked operation does not exist.");
    if (operation.scope.organizationId !== input.scope.organizationId ||
        operation.scope.ventureId !== input.scope.ventureId ||
        (operation.scope.projectId ?? null) !== (input.scope.projectId ?? null)) {
      throw new AgentExecutionError("ASSIGNMENT_SCOPE_MISMATCH", "The assignment and operation must have exactly the same venture and project scope.");
    }
    if (!["classified", "planning", "awaiting_approval", "ready"].includes(operation.status) || !operation.procedure) {
      throw new AgentExecutionError("OPERATION_NOT_CLASSIFIED", "Classify the operation and define its acceptance criteria before proposing agent work.");
    }
    if (!operation.acceptanceCriteria.length) {
      throw new AgentExecutionError("ACCEPTANCE_CRITERIA_REQUIRED", "The linked operation must have acceptance criteria before agent work can be proposed.");
    }
    const operationCriteria = new Map(operation.acceptanceCriteria.map(item => [item.id, item]));
    if (input.acceptanceCriteria.some(item => {
      const recorded = operationCriteria.get(item.id);
      return !recorded || recorded.description !== item.description ||
        recorded.mandatory !== item.mandatory ||
        recorded.verificationMethod !== item.verificationMethod ||
        recorded.evidenceType !== item.evidenceType;
    })) {
      throw new AgentExecutionError("ACCEPTANCE_CRITERIA_MISMATCH", "Assignment acceptance criteria must exactly match criteria recorded on the linked operation.");
    }

    const registered = getAgentProfile(db, input.agentId, input.profileVersion);
    if (!registered ||
        registered.profile.scope.organizationId !== input.scope.organizationId ||
        !registered.profile.scope.ventureIds.includes(input.scope.ventureId)) {
      throw new AgentExecutionError("AGENT_NOT_FOUND", "The selected agent profile does not exist in this venture.");
    }
    if (input.scope.projectId && !registered.profile.scope.projectIds.includes(input.scope.projectId)) {
      throw new AgentExecutionError("AGENT_PROJECT_SCOPE_MISMATCH", "The agent profile is not authorized for this project; project access must be explicitly listed.");
    }
    if (registered.currentLifecycle === "suspended" || registered.currentLifecycle === "retired") {
      throw new AgentExecutionError("AGENT_NOT_ASSIGNABLE", "A suspended or retired agent profile cannot receive new assignments.");
    }
    if (input.allowedToolRefs.some(ref => !registered.profile.toolRefs.includes(ref))) {
      throw new AgentExecutionError("TOOL_REFERENCE_NOT_GRANTED", "An assignment cannot request tools outside the agent profile's granted tool references.");
    }
    if (input.permissionGrantRefs.some(ref => !registered.profile.permissionGrantRefs.includes(ref))) {
      throw new AgentExecutionError("PERMISSION_REFERENCE_NOT_GRANTED", "An assignment cannot request permissions outside the agent profile's granted permission references.");
    }
    if (input.budgetPolicyRef && input.budgetPolicyRef !== registered.profile.budgetPolicyRef) {
      throw new AgentExecutionError("BUDGET_POLICY_MISMATCH", "An assignment must use the budget policy already referenced by its agent profile.");
    }
    for (const dependencyId of input.dependsOnAssignmentIds) {
      const dependency = db.prepare("SELECT organization_id, venture_id, project_id FROM agent_assignments WHERE id = ?").get(dependencyId) as Row | undefined;
      if (!dependency || String(dependency.organization_id) !== input.scope.organizationId ||
          String(dependency.venture_id) !== input.scope.ventureId ||
          (dependency.project_id ? String(dependency.project_id) : null) !== (input.scope.projectId ?? null)) {
        throw new AgentExecutionError("DEPENDENCY_NOT_FOUND", "Every assignment dependency must exist in the same venture and project scope.");
      }
    }

    const id = randomUUID();
    const { idempotencyKey, ...assignmentFields } = input;
    void idempotencyKey;
    const assignment = agentAssignmentRecordSchema.parse({
      ...assignmentFields,
      id,
      status: "proposed",
      createdBy: actorId,
      createdAt: now,
      updatedAt: now,
      version: 1
    });
    db.prepare(`
      INSERT INTO agent_assignments(
        id, organization_id, venture_id, project_id, operation_id, agent_id, profile_version,
        objective, input_refs_json, depends_on_assignment_ids_json, acceptance_criteria_json,
        allowed_tool_refs_json, permission_grant_refs_json, budget_policy_ref, limits_json,
        status, created_by, created_at, updated_at, version, approved_by, approved_at, idempotency_key
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?)
    `).run(
      id, input.scope.organizationId, input.scope.ventureId, input.scope.projectId ?? null,
      input.operationId, input.agentId, input.profileVersion, input.objective,
      JSON.stringify(input.inputRefs), JSON.stringify(input.dependsOnAssignmentIds),
      JSON.stringify(input.acceptanceCriteria), JSON.stringify(input.allowedToolRefs),
      JSON.stringify(input.permissionGrantRefs), input.budgetPolicyRef ?? null,
      JSON.stringify(input.limits), "proposed", actorId, now, now, 1, input.idempotencyKey
    );
    appendEvent(db, id, "agent.assignment.proposed", actorId, {
      operationId: input.operationId, agentId: input.agentId, profileVersion: input.profileVersion,
      objective: input.objective, reason: "Founder proposed a scoped agent assignment"
    }, now);
    return { assignment, replayed: false };
  });
  return transaction();
}

export function getAgentAssignment(db: Database.Database, assignmentId: string): AgentAssignmentRecord | null {
  const row = db.prepare("SELECT * FROM agent_assignments WHERE id = ?").get(assignmentId) as Row | undefined;
  return row ? mapAssignment(row) : null;
}

export function listAgentAssignments(db: Database.Database, inputValue: unknown): AgentAssignmentRecord[] {
  const input = agentAssignmentListCommandSchema.parse(inputValue);
  const clauses = ["organization_id = ?", "venture_id = ?"];
  const values: Array<string | number> = [input.scope.organizationId, input.scope.ventureId];
  if (input.scope.projectId) { clauses.push("project_id = ?"); values.push(input.scope.projectId); }
  if (input.operationId) { clauses.push("operation_id = ?"); values.push(input.operationId); }
  if (input.agentId) { clauses.push("agent_id = ?"); values.push(input.agentId); }
  values.push(input.limit);
  const rows = db.prepare(`SELECT * FROM agent_assignments WHERE ${clauses.join(" AND ")} ORDER BY created_at DESC LIMIT ?`).all(...values) as Row[];
  return rows.map(mapAssignment);
}

export function decideAgentAssignment(
  db: Database.Database,
  inputValue: unknown,
  actorId: string,
  now = new Date().toISOString()
): AgentAssignmentRecord {
  const input = agentAssignmentDecisionCommandSchema.parse(inputValue);
  const transaction = db.transaction(() => {
    const row = db.prepare("SELECT * FROM agent_assignments WHERE id = ?").get(input.assignmentId) as Row | undefined;
    if (!row) throw new AgentExecutionError("ASSIGNMENT_NOT_FOUND", "The agent assignment does not exist.");
    const current = mapAssignment(row);
    if (current.scope.organizationId !== input.scope.organizationId ||
        current.scope.ventureId !== input.scope.ventureId ||
        (current.scope.projectId ?? null) !== (input.scope.projectId ?? null)) {
      throw new AgentExecutionError("ASSIGNMENT_NOT_FOUND", "The agent assignment does not exist in this venture.");
    }
    if (current.version !== input.expectedVersion) throw new AgentExecutionError("VERSION_CONFLICT", "The assignment changed before this decision was recorded.");
    const target = input.decision === "approve" ? "approved" : "rejected";
    const check = evaluateAssignmentTransition(current.status, target, { founderDecisionRecorded: true });
    if (!check.allowed) throw new AgentExecutionError(check.code, check.message);
    const update = db.prepare(`
      UPDATE agent_assignments
      SET status = ?, approved_by = ?, approved_at = ?, updated_at = ?, version = version + 1
      WHERE id = ? AND version = ?
    `).run(target, input.decision === "approve" ? actorId : null, input.decision === "approve" ? now : null, now, input.assignmentId, input.expectedVersion);
    if (update.changes !== 1) throw new AgentExecutionError("VERSION_CONFLICT", "The assignment changed before this decision was recorded.");
    appendEvent(db, current.id, input.decision === "approve" ? "agent.assignment.approved" : "agent.assignment.rejected", actorId, {
      reason: input.reason, version: current.version + 1
    }, now);
    const updated = db.prepare("SELECT * FROM agent_assignments WHERE id = ?").get(input.assignmentId) as Row;
    return mapAssignment(updated);
  });
  return transaction();
}

export function listAgentAssignmentEvents(db: Database.Database, assignmentId: string): AssignmentEvent[] {
  const rows = db.prepare("SELECT * FROM agent_assignment_events WHERE assignment_id = ? ORDER BY sequence").all(assignmentId) as Row[];
  return rows.map(row => ({
    id: String(row.id),
    assignmentId: String(row.assignment_id),
    eventType: String(row.event_type),
    actorId: String(row.actor_id),
    payload: JSON.parse(String(row.payload_json)),
    occurredAt: String(row.occurred_at)
  }));
}
