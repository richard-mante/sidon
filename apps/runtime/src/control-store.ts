import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import {
  budgetLimitSchema,
  emergencyControlSchema,
  type BudgetLimit,
  type BudgetScopeType,
  type EmergencyControlEvent,
  type PolicyActionRequest
} from "@sidon/contracts";

type Row = Record<string, unknown>;
type ControlActor = { type: "founder" | "agent" | "system"; id: string };

export class ControlStoreError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "ControlStoreError";
  }
}

export function initializeControlStore(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS budget_limits (
      id TEXT NOT NULL,
      version INTEGER NOT NULL,
      organization_id TEXT NOT NULL,
      venture_id TEXT,
      scope_type TEXT NOT NULL,
      scope_id TEXT NOT NULL,
      workflow_id TEXT,
      agent_run_id TEXT,
      model_call_id TEXT,
      amount REAL NOT NULL CHECK(amount > 0),
      currency TEXT NOT NULL,
      starts_at TEXT NOT NULL,
      ends_at TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY(id, version)
    );
    CREATE TABLE IF NOT EXISTS budget_reservations (
      id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL,
      budget_limit_id TEXT NOT NULL,
      budget_limit_version INTEGER NOT NULL,
      operation_id TEXT NOT NULL,
      organization_id TEXT NOT NULL,
      venture_id TEXT NOT NULL,
      amount REAL NOT NULL CHECK(amount >= 0),
      currency TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY(budget_limit_id, budget_limit_version) REFERENCES budget_limits(id, version)
    );
    CREATE INDEX IF NOT EXISTS budget_reservations_group_idx ON budget_reservations(group_id);
    CREATE TABLE IF NOT EXISTS budget_reservation_events (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      reservation_id TEXT NOT NULL REFERENCES budget_reservations(id),
      status TEXT NOT NULL CHECK(status IN ('reserved', 'committed', 'released')),
      actual_amount REAL,
      actor_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      occurred_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS emergency_control_events (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      organization_id TEXT NOT NULL,
      venture_id TEXT,
      state TEXT NOT NULL CHECK(state IN ('stopped', 'resumed')),
      actor_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      occurred_at TEXT NOT NULL
    );
    CREATE TRIGGER IF NOT EXISTS budget_limits_no_update
      BEFORE UPDATE ON budget_limits BEGIN
        SELECT RAISE(ABORT, 'budget limit versions are immutable');
      END;
    CREATE TRIGGER IF NOT EXISTS budget_limits_no_delete
      BEFORE DELETE ON budget_limits BEGIN
        SELECT RAISE(ABORT, 'budget limit versions are immutable');
      END;
    CREATE TRIGGER IF NOT EXISTS budget_reservations_no_update
      BEFORE UPDATE ON budget_reservations BEGIN
        SELECT RAISE(ABORT, 'budget reservations are immutable');
      END;
    CREATE TRIGGER IF NOT EXISTS budget_reservations_no_delete
      BEFORE DELETE ON budget_reservations BEGIN
        SELECT RAISE(ABORT, 'budget reservations are immutable');
      END;
    CREATE TRIGGER IF NOT EXISTS budget_reservation_events_no_update
      BEFORE UPDATE ON budget_reservation_events BEGIN
        SELECT RAISE(ABORT, 'budget reservation history is append-only');
      END;
    CREATE TRIGGER IF NOT EXISTS budget_reservation_events_no_delete
      BEFORE DELETE ON budget_reservation_events BEGIN
        SELECT RAISE(ABORT, 'budget reservation history is append-only');
      END;
    CREATE TRIGGER IF NOT EXISTS emergency_control_events_no_update
      BEFORE UPDATE ON emergency_control_events BEGIN
        SELECT RAISE(ABORT, 'emergency control history is append-only');
      END;
    CREATE TRIGGER IF NOT EXISTS emergency_control_events_no_delete
      BEFORE DELETE ON emergency_control_events BEGIN
        SELECT RAISE(ABORT, 'emergency control history is append-only');
      END;
  `);
}

export function createBudgetLimit(
  db: Database.Database,
  inputValue: unknown,
  actor: ControlActor
): BudgetLimit {
  const limit = budgetLimitSchema.parse(inputValue);
  if (actor.type !== "founder" || actor.id !== limit.createdBy) {
    throw new ControlStoreError("BUDGET_ADMIN_UNAUTHORIZED", "Only the authenticated founder may configure budget limits.");
  }
  const transaction = db.transaction(() => {
    const previous = db.prepare("SELECT MAX(version) AS version FROM budget_limits WHERE id = ?").get(limit.id) as Row | undefined;
    const latestVersion = Number(previous?.version ?? 0);
    if (latestVersion > 0) {
      const prior = db.prepare("SELECT organization_id, venture_id, scope_type, scope_id, starts_at, ends_at, currency FROM budget_limits WHERE id = ? AND version = ?").get(limit.id, latestVersion) as Row;
      if (String(prior.organization_id) !== limit.scope.organizationId || (prior.venture_id ?? undefined) !== limit.scope.ventureId || String(prior.scope_type) !== limit.scopeType || String(prior.scope_id) !== limit.scopeId || String(prior.starts_at) !== limit.startsAt || String(prior.ends_at) !== limit.endsAt || String(prior.currency).toUpperCase() !== limit.currency.toUpperCase()) {
        throw new ControlStoreError("BUDGET_PERIOD_IMMUTABLE", "A budget version may change its limit, but its scope and period are immutable; create a new budget ID for a new period.");
      }
    }
    if (limit.version <= latestVersion) {
      throw new ControlStoreError("BUDGET_VERSION_NOT_INCREASING", "A new budget limit version must be greater than existing versions.");
    }
    db.prepare(`
      INSERT INTO budget_limits(
        id, version, organization_id, venture_id, scope_type, scope_id, workflow_id, agent_run_id,
        model_call_id, amount, currency, starts_at, ends_at, created_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      limit.id, limit.version, limit.scope.organizationId, limit.scope.ventureId ?? null,
      limit.scopeType, limit.scopeId, limit.workflowId ?? null, limit.agentRunId ?? null,
      limit.modelCallId ?? null, limit.amount, limit.currency.toUpperCase(),
      limit.startsAt, limit.endsAt, limit.createdBy, limit.createdAt
    );
    return limit;
  });
  return transaction();
}

function applicableBudgetLimits(
  db: Database.Database,
  scope: PolicyActionRequest["scope"],
  dimensions: Pick<PolicyActionRequest, "workflowId" | "agentRunId" | "modelCallId">,
  now: string
): Array<{ id: string; version: number; amount: number; currency: string }> {
  const rows = db.prepare(`
    SELECT b.id, b.version, b.amount, b.currency, b.scope_type, b.scope_id
    FROM budget_limits b
    WHERE b.organization_id = ? AND (b.venture_id IS NULL OR b.venture_id = ?)
      AND b.version = (SELECT MAX(latest.version) FROM budget_limits latest WHERE latest.id = b.id)
      AND b.starts_at <= ? AND b.ends_at > ?
  `).all(scope.organizationId, scope.ventureId, now, now) as Row[];
  return rows.filter(row => {
    const type = String(row.scope_type) as BudgetScopeType;
    const id = String(row.scope_id);
    if (type === "organization") return id === scope.organizationId;
    if (type === "venture") return id === scope.ventureId;
    if (type === "workflow") return dimensions.workflowId === id;
    if (type === "agent_run") return dimensions.agentRunId === id;
    return dimensions.modelCallId === id;
  }).map(row => ({
    id: String(row.id),
    version: Number(row.version),
    amount: Number(row.amount),
    currency: String(row.currency)
  }));
}

function usedBudget(db: Database.Database, budgetId: string): number {
  const row = db.prepare(`
    SELECT COALESCE(SUM(
      CASE
        WHEN e.status = 'reserved' THEN r.amount
        WHEN e.status = 'committed' THEN COALESCE(e.actual_amount, 0)
        ELSE 0
      END
    ), 0) AS used
    FROM budget_reservations r
    JOIN budget_reservation_events e ON e.reservation_id = r.id
    WHERE r.budget_limit_id = ?
      AND e.sequence = (
        SELECT MAX(latest.sequence) FROM budget_reservation_events latest
        WHERE latest.reservation_id = r.id
      )
  `).get(budgetId) as Row;
  return Number(row.used);
}

export function isBudgetAvailable(
  db: Database.Database,
  request: Pick<PolicyActionRequest, "scope" | "workflowId" | "agentRunId" | "modelCallId" | "estimatedCost">,
  now: string
): boolean {
  const { amount, currency } = request.estimatedCost;
  const limits = applicableBudgetLimits(db, request.scope, request, now);
  if (limits.length === 0) return false;
  if (limits.some(limit => limit.currency.toUpperCase() !== currency.toUpperCase())) return false;
  return limits.every(limit => limit.amount - usedBudget(db, limit.id) >= amount);
}


/**
 * Checks whether an action is covered by an already-active run reservation.
 * The reservation must cover every currently applicable budget version,
 * match the operation/scope/currency, and have enough reserved headroom.
 */
export function isBudgetReservationAvailable(
  db: Database.Database,
  input: {
    groupId: string;
    operationId: string;
    scope: PolicyActionRequest["scope"];
    workflowId?: string;
    agentRunId?: string;
    modelCallId?: string;
    estimatedCost: PolicyActionRequest["estimatedCost"];
  },
  now: string
): boolean {
  const limits = applicableBudgetLimits(db, input.scope, input, now);
  if (limits.length === 0) return false;

  const rows = db.prepare(`
    SELECT r.*, e.status, e.sequence
    FROM budget_reservations r
    JOIN budget_reservation_events e ON e.reservation_id = r.id
    WHERE r.group_id = ? AND e.sequence = (
      SELECT MAX(latest.sequence) FROM budget_reservation_events latest
      WHERE latest.reservation_id = r.id
    )
  `).all(input.groupId) as Row[];
  if (rows.length !== limits.length) return false;

  return limits.every(limit => {
    const row = rows.find(item =>
      String(item.budget_limit_id) === limit.id &&
      Number(item.budget_limit_version) === limit.version
    );
    if (!row || row.status !== "reserved") return false;
    if (String(row.operation_id) !== input.operationId ||
        String(row.organization_id) !== input.scope.organizationId ||
        String(row.venture_id) !== input.scope.ventureId) return false;
    if (String(row.currency).toUpperCase() !== input.estimatedCost.currency.toUpperCase() ||
        limit.currency.toUpperCase() !== input.estimatedCost.currency.toUpperCase()) return false;
    if (Number(row.amount) < input.estimatedCost.amount) return false;
    return limit.amount - usedBudget(db, limit.id) >= 0;
  });
}

export function reserveActionBudget(
  db: Database.Database,
  input: {
    groupId: string;
    operationId: string;
    scope: PolicyActionRequest["scope"];
    workflowId?: string;
    agentRunId?: string;
    modelCallId?: string;
    amount: number;
    currency: string;
    actorId: string;
    reason: string;
    occurredAt: string;
  }
): string {
  if (!Number.isFinite(input.amount) || input.amount < 0 || input.currency.trim().length !== 3) throw new ControlStoreError("INVALID_BUDGET_AMOUNT", "Budget reservation amount and three-letter currency must be valid.");
  const transaction = db.transaction(() => {
    const existing = db.prepare("SELECT 1 FROM budget_reservations WHERE group_id = ?").get(input.groupId);
    if (existing) throw new ControlStoreError("RESERVATION_EXISTS", "Budget reservation group IDs are idempotent and cannot be reused.");
    const limits = applicableBudgetLimits(db, input.scope, input, input.occurredAt);
    if (limits.length === 0) throw new ControlStoreError("BUDGET_NOT_CONFIGURED", "No active budget covers this scope.");
    if (limits.some(limit => limit.currency.toUpperCase() !== input.currency.toUpperCase())) throw new ControlStoreError("BUDGET_CURRENCY_MISMATCH", "All applicable budgets must use the action currency; currency conversion is not enabled.");
    for (const limit of limits) {
      if (limit.amount - usedBudget(db, limit.id) < input.amount) {
        throw new ControlStoreError("BUDGET_EXCEEDED", "The requested reservation exceeds an applicable budget limit.");
      }
    }
    for (const limit of limits) {
      const reservationId = randomUUID();
      db.prepare(`
        INSERT INTO budget_reservations(
          id, group_id, budget_limit_id, budget_limit_version, operation_id,
          organization_id, venture_id, amount, currency, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        reservationId, input.groupId, limit.id, limit.version, input.operationId,
        input.scope.organizationId, input.scope.ventureId, input.amount,
        input.currency.toUpperCase(), input.occurredAt
      );
      db.prepare(`
        INSERT INTO budget_reservation_events(id, reservation_id, status, actual_amount, actor_id, reason, occurred_at)
        VALUES (?, ?, 'reserved', NULL, ?, ?, ?)
      `).run(randomUUID(), reservationId, input.actorId, input.reason, input.occurredAt);
    }
    return input.groupId;
  });
  return transaction();
}

export function settleBudgetReservation(
  db: Database.Database,
  input: { groupId: string; actualAmount: number; actorId: string; reason: string; occurredAt: string }
): void {
  if (!Number.isFinite(input.actualAmount) || input.actualAmount < 0) throw new ControlStoreError("INVALID_BUDGET_AMOUNT", "Actual spend must be non-negative.");
  const transaction = db.transaction(() => {
    const rows = db.prepare(`
      SELECT r.*, e.status FROM budget_reservations r
      JOIN budget_reservation_events e ON e.reservation_id = r.id
      WHERE r.group_id = ? AND e.sequence = (
        SELECT MAX(latest.sequence) FROM budget_reservation_events latest WHERE latest.reservation_id = r.id
      )
    `).all(input.groupId) as Row[];
    const firstReservation = rows[0];
    if (!firstReservation) throw new ControlStoreError("RESERVATION_NOT_FOUND", "The budget reservation does not exist.");
    if (rows.some(row => row.status !== "reserved")) throw new ControlStoreError("RESERVATION_NOT_ACTIVE", "Only active reservations can be settled.");
    const reservedAmount = Number(firstReservation.amount);
    if (input.actualAmount > reservedAmount) {
      for (const row of rows) {
        const extra = input.actualAmount - reservedAmount;
        const budgetId = String(row.budget_limit_id);
        const budget = db.prepare("SELECT amount FROM budget_limits WHERE id = ? AND version = ?")
          .get(budgetId, Number(row.budget_limit_version)) as Row | undefined;
        if (!budget || Number(budget.amount) - usedBudget(db, budgetId) < extra) {
          throw new ControlStoreError("BUDGET_EXCEEDED", "Actual spend exceeds the reserved amount and remaining budget.");
        }
      }
    }
    for (const row of rows) {
      db.prepare(`
        INSERT INTO budget_reservation_events(id, reservation_id, status, actual_amount, actor_id, reason, occurred_at)
        VALUES (?, ?, 'committed', ?, ?, ?, ?)
      `).run(randomUUID(), String(row.id), input.actualAmount, input.actorId, input.reason, input.occurredAt);
    }
  });
  transaction();
}

export function releaseBudgetReservation(
  db: Database.Database,
  input: { groupId: string; actorId: string; reason: string; occurredAt: string }
): void {
  const transaction = db.transaction(() => {
    const rows = db.prepare(`
      SELECT r.id, e.status FROM budget_reservations r
      JOIN budget_reservation_events e ON e.reservation_id = r.id
      WHERE r.group_id = ? AND e.sequence = (
        SELECT MAX(latest.sequence) FROM budget_reservation_events latest WHERE latest.reservation_id = r.id
      )
    `).all(input.groupId) as Row[];
    if (rows.length === 0) throw new ControlStoreError("RESERVATION_NOT_FOUND", "The budget reservation does not exist.");
    if (rows.some(row => row.status !== "reserved")) throw new ControlStoreError("RESERVATION_NOT_ACTIVE", "Only active reservations can be released.");
    for (const row of rows) {
      db.prepare(`
        INSERT INTO budget_reservation_events(id, reservation_id, status, actual_amount, actor_id, reason, occurred_at)
        VALUES (?, ?, 'released', NULL, ?, ?, ?)
      `).run(randomUUID(), String(row.id), input.actorId, input.reason, input.occurredAt);
    }
  });
  transaction();
}

export function setEmergencyControl(
  db: Database.Database,
  inputValue: unknown,
  actor: ControlActor
): EmergencyControlEvent {
  const event = emergencyControlSchema.parse(inputValue);
  if (actor.type !== "founder" || actor.id !== event.actorId) {
    throw new ControlStoreError("EMERGENCY_CONTROL_UNAUTHORIZED", "Only the authenticated founder may change emergency controls.");
  }
  const transaction = db.transaction(() => {
    const latest = db.prepare(`
      SELECT state FROM emergency_control_events
      WHERE organization_id = ? AND venture_id IS ?
      ORDER BY sequence DESC LIMIT 1
    `).get(event.organizationId, event.ventureId ?? null) as Row | undefined;
    if (event.state === "resumed" && latest?.state !== "stopped") {
      throw new ControlStoreError("EMERGENCY_STOP_NOT_ACTIVE", "This scope does not have an active emergency stop.");
    }
    db.prepare(`
      INSERT INTO emergency_control_events(id, organization_id, venture_id, state, actor_id, reason, occurred_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(randomUUID(), event.organizationId, event.ventureId ?? null, event.state, actor.id, event.reason, event.occurredAt);
    return event;
  });
  return transaction();
}

export function isEmergencyStopActive(
  db: Database.Database,
  scope: PolicyActionRequest["scope"]
): boolean {
  const rows = db.prepare(`
    SELECT e.venture_id, e.state
    FROM emergency_control_events e
    WHERE e.organization_id = ? AND (e.venture_id IS NULL OR e.venture_id = ?)
      AND e.sequence = (
        SELECT MAX(latest.sequence) FROM emergency_control_events latest
        WHERE latest.organization_id = e.organization_id
          AND latest.venture_id IS e.venture_id
      )
  `).all(scope.organizationId, scope.ventureId) as Row[];
  return rows.some(row => row.state === "stopped");
}
