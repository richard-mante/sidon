import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import {
  operationClassificationSchema,
  operationIntakeSchema,
  operationTransitionSchema,
  type OperationClassification,
  type OperationIntake,
  type OperationRisk,
  type OperationStatus,
  type OperationTransition
} from "@sidon/contracts";
import { evaluateOperationTransition, type TransitionGuards } from "@sidon/domain";
import { assertProcedureApplicable } from "./procedure-registry.js";

type Row = Record<string, unknown>;

export type StoredOperation = {
  id: string;
  scope: OperationIntake["scope"];
  objective: string;
  category: string;
  priority: OperationIntake["priority"];
  risk: OperationRisk | null;
  status: OperationStatus;
  procedure: { procedureId: string; version: string } | null;
  acceptanceCriteria: Array<{
    id: string;
    description: string;
    mandatory: boolean;
    verificationMethod: "automated" | "independent_agent" | "human" | "external_confirmation";
    evidenceType: string;
  }>;
  inputRefs: string[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  version: number;
};

export class OperationTransitionError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "OperationTransitionError";
  }
}

export function initializeOperationStore(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS operations (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL,
      venture_id TEXT NOT NULL,
      project_id TEXT,
      objective TEXT NOT NULL,
      category TEXT NOT NULL,
      priority TEXT NOT NULL,
      risk TEXT,
      status TEXT NOT NULL,
      procedure_id TEXT,
      procedure_version TEXT,
      acceptance_criteria_json TEXT NOT NULL DEFAULT '[]',
      input_refs_json TEXT NOT NULL DEFAULT '[]',
      created_by TEXT NOT NULL,
      idempotency_key TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      version INTEGER NOT NULL CHECK(version >= 1),
      UNIQUE(organization_id, idempotency_key)
    );
    CREATE INDEX IF NOT EXISTS operations_scope_created_idx
      ON operations(organization_id, venture_id, created_at DESC);
    CREATE TRIGGER IF NOT EXISTS operations_scope_insert
      BEFORE INSERT ON operations
      WHEN NOT EXISTS (
        SELECT 1 FROM ventures
        WHERE organization_id = NEW.organization_id AND id = NEW.venture_id
      ) BEGIN
        SELECT RAISE(ABORT, 'operation scope must reference an existing venture');
      END;
    CREATE TRIGGER IF NOT EXISTS operations_scope_update
      BEFORE UPDATE OF organization_id, venture_id ON operations
      WHEN NOT EXISTS (
        SELECT 1 FROM ventures
        WHERE organization_id = NEW.organization_id AND id = NEW.venture_id
      ) BEGIN
        SELECT RAISE(ABORT, 'operation scope must reference an existing venture');
      END;
    CREATE TABLE IF NOT EXISTS operation_transitions (
      id TEXT PRIMARY KEY,
      operation_id TEXT NOT NULL REFERENCES operations(id),
      from_status TEXT NOT NULL,
      to_status TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      occurred_at TEXT NOT NULL,
      version_before INTEGER NOT NULL,
      version_after INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS operation_transitions_operation_idx
      ON operation_transitions(operation_id, occurred_at);
    CREATE TABLE IF NOT EXISTS operation_events (
      id TEXT PRIMARY KEY,
      operation_id TEXT NOT NULL REFERENCES operations(id),
      event_type TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      occurred_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS operation_events_operation_idx
      ON operation_events(operation_id, occurred_at);
    CREATE TRIGGER IF NOT EXISTS operation_transitions_no_update
      BEFORE UPDATE ON operation_transitions BEGIN
        SELECT RAISE(ABORT, 'operation transition history is append-only');
      END;
    CREATE TRIGGER IF NOT EXISTS operation_transitions_no_delete
      BEFORE DELETE ON operation_transitions BEGIN
        SELECT RAISE(ABORT, 'operation transition history is append-only');
      END;
    CREATE TRIGGER IF NOT EXISTS operation_events_no_update
      BEFORE UPDATE ON operation_events BEGIN
        SELECT RAISE(ABORT, 'operation event history is append-only');
      END;
    CREATE TRIGGER IF NOT EXISTS operation_events_no_delete
      BEFORE DELETE ON operation_events BEGIN
        SELECT RAISE(ABORT, 'operation event history is append-only');
      END;
  `);
}

function mapOperation(row: Row): StoredOperation {
  return {
    id: String(row.id),
    scope: {
      organizationId: String(row.organization_id),
      ventureId: String(row.venture_id),
      ...(row.project_id ? { projectId: String(row.project_id) } : {})
    },
    objective: String(row.objective),
    category: String(row.category),
    priority: String(row.priority) as OperationIntake["priority"],
    risk: row.risk ? String(row.risk) as OperationRisk : null,
    status: String(row.status) as OperationStatus,
    procedure: row.procedure_id ? {
      procedureId: String(row.procedure_id),
      version: String(row.procedure_version)
    } : null,
    acceptanceCriteria: JSON.parse(String(row.acceptance_criteria_json)) as StoredOperation["acceptanceCriteria"],
    inputRefs: JSON.parse(String(row.input_refs_json)) as string[],
    createdBy: String(row.created_by),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    version: Number(row.version)
  };
}

function appendEvent(
  db: Database.Database,
  operationId: string,
  eventType: string,
  actorId: string,
  payload: unknown,
  occurredAt: string
): void {
  db.prepare(`
    INSERT INTO operation_events(id, operation_id, event_type, actor_id, payload_json, occurred_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(randomUUID(), operationId, eventType, actorId, JSON.stringify(payload), occurredAt);
}

function appendTransition(db: Database.Database, command: OperationTransition, versionBefore: number): void {
  db.prepare(`
    INSERT INTO operation_transitions(
      id, operation_id, from_status, to_status, actor_id, reason, occurred_at, version_before, version_after
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    randomUUID(), command.operationId, command.from, command.to, command.actorId,
    command.reason, command.occurredAt, versionBefore, versionBefore + 1
  );
  appendEvent(db, command.operationId, "operation.transitioned", command.actorId, {
    from: command.from, to: command.to, reason: command.reason, version: versionBefore + 1
  }, command.occurredAt);
}

export function createOperation(
  db: Database.Database,
  inputValue: unknown,
  now = new Date().toISOString()
): { operation: StoredOperation; replayed: boolean } {
  const input = operationIntakeSchema.parse(inputValue);
  const idempotencyKey = input.idempotencyKey ?? randomUUID();
  const transaction = db.transaction(() => {
    const existing = db.prepare(
      "SELECT * FROM operations WHERE organization_id = ? AND idempotency_key = ?"
    ).get(input.scope.organizationId, idempotencyKey) as Row | undefined;
    if (existing) {
      const operation = mapOperation(existing);
      const same = operation.scope.ventureId === input.scope.ventureId
        && operation.scope.projectId === input.scope.projectId
        && operation.objective === input.objective
        && operation.category === input.category
        && operation.priority === input.priority
        && operation.createdBy === input.requestedBy
        && JSON.stringify(operation.inputRefs) === JSON.stringify(input.inputRefs);
      if (!same) throw new OperationTransitionError("IDEMPOTENCY_CONFLICT", "The operation idempotency key was reused with different input.");
      return { operation, replayed: true };
    }
    if (input.scope.projectId) {
      const project = db.prepare(
        "SELECT organization_id, venture_id, status FROM projects WHERE id = ?"
      ).get(input.scope.projectId) as Row | undefined;
      if (!project ||
          String(project.organization_id) !== input.scope.organizationId ||
          String(project.venture_id) !== input.scope.ventureId ||
          String(project.status) !== "active") {
        throw new OperationTransitionError(
          "PROJECT_SCOPE_UNAVAILABLE",
          "A project-scoped operation must reference an active project in the same organization and venture."
        );
      }
    }

    const id = randomUUID();
    db.prepare(`
      INSERT INTO operations(
        id, organization_id, venture_id, project_id, objective, category, priority,
        status, acceptance_criteria_json, input_refs_json, created_by, idempotency_key,
        created_at, updated_at, version
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'received', '[]', ?, ?, ?, ?, ?, 1)
    `).run(
      id, input.scope.organizationId, input.scope.ventureId, input.scope.projectId ?? null,
      input.objective, input.category, input.priority, JSON.stringify(input.inputRefs),
      input.requestedBy, idempotencyKey, now, now
    );
    appendEvent(db, id, "operation.received", input.requestedBy, {
      scope: input.scope, category: input.category, priority: input.priority
    }, now);
    const row = db.prepare("SELECT * FROM operations WHERE id = ?").get(id) as Row;
    return { operation: mapOperation(row), replayed: false };
  });
  return transaction();
}

export function classifyOperation(
  db: Database.Database,
  inputValue: unknown
): StoredOperation {
  const input: OperationClassification = operationClassificationSchema.parse(inputValue);
  const transaction = db.transaction(() => {
    const row = db.prepare("SELECT * FROM operations WHERE id = ?").get(input.operationId) as Row | undefined;
    if (!row) throw new OperationTransitionError("OPERATION_NOT_FOUND", "The operation does not exist.");
    const current = mapOperation(row);
    assertProcedureApplicable(
      db,
      current.scope.organizationId,
      input.procedure.procedureId,
      input.procedure.version,
      input.risk,
      input.acceptanceCriteria.map(item => item.id)
    );
    const command: OperationTransition = {
      operationId: input.operationId,
      expectedVersion: input.expectedVersion,
      from: current.status,
      to: "classified",
      actorId: input.actorId,
      reason: input.reason,
      occurredAt: input.occurredAt
    };
    const check = evaluateOperationTransition(current.status, current.version, command);
    if (!check.allowed) throw new OperationTransitionError(check.code, check.message);
    const update = db.prepare(`
      UPDATE operations
      SET risk = ?, procedure_id = ?, procedure_version = ?, acceptance_criteria_json = ?,
          status = 'classified', updated_at = ?, version = version + 1
      WHERE id = ? AND version = ? AND status = 'received'
    `).run(
      input.risk, input.procedure.procedureId, input.procedure.version,
      JSON.stringify(input.acceptanceCriteria), input.occurredAt, input.operationId, input.expectedVersion
    );
    if (update.changes !== 1) throw new OperationTransitionError("VERSION_CONFLICT", "The operation changed during classification.");
    appendTransition(db, command, current.version);
    const updated = db.prepare("SELECT * FROM operations WHERE id = ?").get(input.operationId) as Row;
    return mapOperation(updated);
  });
  return transaction();
}

export function transitionOperation(
  db: Database.Database,
  commandValue: unknown,
  trustedGuards: TransitionGuards
): StoredOperation {
  const command = operationTransitionSchema.parse(commandValue);
  const transaction = db.transaction(() => {
    const row = db.prepare("SELECT * FROM operations WHERE id = ?").get(command.operationId) as Row | undefined;
    if (!row) throw new OperationTransitionError("OPERATION_NOT_FOUND", "The operation does not exist.");
    const current = mapOperation(row);
    const check = evaluateOperationTransition(current.status, current.version, command, trustedGuards);
    if (!check.allowed) throw new OperationTransitionError(check.code, check.message);
    const update = db.prepare(`
      UPDATE operations SET status = ?, updated_at = ?, version = version + 1
      WHERE id = ? AND version = ? AND status = ?
    `).run(command.to, command.occurredAt, command.operationId, command.expectedVersion, command.from);
    if (update.changes !== 1) throw new OperationTransitionError("VERSION_CONFLICT", "The operation changed during transition.");
    appendTransition(db, command, current.version);
    const updated = db.prepare("SELECT * FROM operations WHERE id = ?").get(command.operationId) as Row;
    return mapOperation(updated);
  });
  return transaction();
}

export function getOperation(db: Database.Database, operationId: string): StoredOperation | null {
  const row = db.prepare("SELECT * FROM operations WHERE id = ?").get(operationId) as Row | undefined;
  return row ? mapOperation(row) : null;
}

export function listOperations(
  db: Database.Database,
  scope: OperationIntake["scope"],
  limit = 50
): StoredOperation[] {
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new OperationTransitionError("INVALID_LIMIT", "Operation list limit must be between 1 and 100.");
  }
  const rows = scope.projectId
    ? db.prepare(`
        SELECT * FROM operations
        WHERE organization_id = ? AND venture_id = ? AND project_id = ?
        ORDER BY created_at DESC
        LIMIT ?
      `).all(scope.organizationId, scope.ventureId, scope.projectId, limit) as Row[]
    : db.prepare(`
        SELECT * FROM operations
        WHERE organization_id = ? AND venture_id = ?
        ORDER BY created_at DESC
        LIMIT ?
      `).all(scope.organizationId, scope.ventureId, limit) as Row[];
  return rows.map(mapOperation);
}

export function listOperationTransitions(db: Database.Database, operationId: string): Array<{
  id: string; from: OperationStatus; to: OperationStatus; actorId: string;
  reason: string; occurredAt: string; versionBefore: number; versionAfter: number;
}> {
  const rows = db.prepare(`
    SELECT * FROM operation_transitions WHERE operation_id = ? ORDER BY version_before, id
  `).all(operationId) as Row[];
  return rows.map(row => ({
    id: String(row.id),
    from: String(row.from_status) as OperationStatus,
    to: String(row.to_status) as OperationStatus,
    actorId: String(row.actor_id),
    reason: String(row.reason),
    occurredAt: String(row.occurred_at),
    versionBefore: Number(row.version_before),
    versionAfter: Number(row.version_after)
  }));
}

export function listOperationEvents(db: Database.Database, operationId: string): Array<{
  id: string; eventType: string; actorId: string; payload: unknown; occurredAt: string;
}> {
  const rows = db.prepare("SELECT * FROM operation_events WHERE operation_id = ? ORDER BY rowid").all(operationId) as Row[];
  return rows.map(row => ({
    id: String(row.id),
    eventType: String(row.event_type),
    actorId: String(row.actor_id),
    payload: JSON.parse(String(row.payload_json)) as unknown,
    occurredAt: String(row.occurred_at)
  }));
}
