import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import test from "node:test";
import { ControlStoreError, createBudgetLimit, initializeControlStore, isBudgetAvailable, reserveActionBudget, releaseBudgetReservation, setEmergencyControl, settleBudgetReservation } from "./control-store.js";
import {
  createPermissionGrant,
  decideActionApproval,
  evaluateStoredPolicyAction,
  initializePolicyStore,
  PolicyStoreError,
  requestActionApproval,
  revokeActionApproval,
  revokePermissionGrant
} from "./policy-store.js";

const timestamp = "2026-12-05T00:00:00.000Z";
const digest = "e".repeat(64);

function setup() {
  const db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  initializePolicyStore(db);
  initializeControlStore(db);
  createBudgetLimit(db, {
    id: "budget:organization",
    version: 1,
    scope: { organizationId: "founder" },
    scopeType: "organization",
    scopeId: "founder",
    amount: 100,
    currency: "USD",
    startsAt: timestamp,
    endsAt: "2027-01-01T00:00:00.000Z",
    createdBy: "founder",
    createdAt: timestamp
  }, { type: "founder", id: "founder" });
  return db;
}

function permission() {
  return {
    id: "grant:release",
    version: 1,
    scope: { organizationId: "founder", ventureId: "sandbox" },
    subjectType: "agent",
    subjectId: "agent:release",
    effect: "allow",
    actionTypes: ["production.deploy"],
    toolRefs: ["deployment.create"],
    riskCeiling: "high",
    environments: ["production"],
    requiresApproval: true,
    issuedBy: "founder",
    issuedAt: timestamp,
    expiresAt: "2027-01-01T00:00:00.000Z"
  };
}

function action() {
  return {
    operationId: "00000000-0000-4000-8000-000000000001",
    scope: { organizationId: "founder", ventureId: "sandbox" },
    actorType: "agent",
    actorId: "agent:release",
    actionClass: "D",
    actionType: "production.deploy",
    toolRef: "deployment.create",
    risk: "high",
    environment: "production",
    payloadDigest: digest,
    estimatedCost: { amount: 2, currency: "USD" },
    policyVersion: "1.0.0",
    requestedAt: timestamp
  };
}

function approvalRequest() {
  return {
    id: randomUUID(),
    operationId: action().operationId,
    scope: action().scope,
    requestedBy: "agent:release",
    actionType: "production.deploy",
    target: "service:api",
    payloadDigest: digest,
    expectedSideEffects: ["Deploy the approved release"],
    estimatedCost: { amount: 2, currency: "USD" },
    policyVersion: "1.0.0",
    requestedAt: timestamp,
    expiresAt: "2026-12-05T01:00:00.000Z"
  };
}

test("zero-cost actions still require an active budget and leave an auditable reservation", () => {
  const covered = setup();
  try {
    const zeroCost = { ...action(), estimatedCost: { amount: 0, currency: "USD" } };
    assert.equal(isBudgetAvailable(covered, zeroCost, timestamp), true);
    const groupId = reserveActionBudget(covered, {
      groupId: randomUUID(),
      operationId: zeroCost.operationId,
      scope: zeroCost.scope,
      amount: 0,
      currency: "USD",
      actorId: "agent:release",
      reason: "Record zero-cost governed work",
      occurredAt: timestamp
    });
    const rows = covered.prepare("SELECT amount FROM budget_reservations WHERE group_id = ?").all(groupId) as Array<{ amount: number }>;
    assert.deepEqual(rows, [{ amount: 0 }]);
  } finally {
    covered.close();
  }

  const uncovered = new Database(":memory:");
  uncovered.pragma("foreign_keys = ON");
  initializePolicyStore(uncovered);
  initializeControlStore(uncovered);
  try {
    const zeroCost = { ...action(), estimatedCost: { amount: 0, currency: "USD" } };
    assert.equal(isBudgetAvailable(uncovered, zeroCost, timestamp), false);
    assert.throws(
      () => reserveActionBudget(uncovered, {
        groupId: randomUUID(),
        operationId: zeroCost.operationId,
        scope: zeroCost.scope,
        amount: 0,
        currency: "USD",
        actorId: "agent:release",
        reason: "Attempt uncovered zero-cost work",
        occurredAt: timestamp
      }),
      (error: unknown) => error instanceof ControlStoreError && error.code === "BUDGET_NOT_CONFIGURED"
    );
  } finally {
    uncovered.close();
  }
});

test("currency mismatch across applicable budget scopes fails closed", () => {
  const db = setup();
  try {
    createBudgetLimit(db, {
      id: "budget:venture",
      version: 1,
      scope: { organizationId: "founder", ventureId: "sandbox" },
      scopeType: "venture",
      scopeId: "sandbox",
      amount: 100,
      currency: "EUR",
      startsAt: timestamp,
      endsAt: "2027-01-01T00:00:00.000Z",
      createdBy: "founder",
      createdAt: timestamp
    }, { type: "founder", id: "founder" });
    assert.equal(isBudgetAvailable(db, action(), timestamp), false);
    assert.throws(
      () => reserveActionBudget(db, {
        groupId: randomUUID(),
        operationId: action().operationId,
        scope: action().scope,
        amount: 2,
        currency: "USD",
        actorId: "agent:release",
        reason: "Attempt currency mismatch",
        occurredAt: timestamp
      }),
      (error: unknown) => error instanceof ControlStoreError && error.code === "BUDGET_CURRENCY_MISMATCH"
    );
  } finally {
    db.close();
  }
});

test("budget revisions preserve scope and period; new periods use new IDs", () => {
  const db = setup();
  try {
    assert.throws(
      () => createBudgetLimit(db, {
        id: "budget:organization",
        version: 2,
        scope: { organizationId: "founder" },
        scopeType: "organization",
        scopeId: "founder",
        amount: 150,
        currency: "USD",
        startsAt: "2027-01-01T00:00:00.000Z",
        endsAt: "2027-02-01T00:00:00.000Z",
        createdBy: "founder",
        createdAt: "2027-01-01T00:00:00.000Z"
      }, { type: "founder", id: "founder" }),
      (error: unknown) => error instanceof ControlStoreError && error.code === "BUDGET_PERIOD_IMMUTABLE"
    );
    assert.throws(
      () => createBudgetLimit(db, {
        id: "budget:organization",
        version: 2,
        scope: { organizationId: "founder" },
        scopeType: "organization",
        scopeId: "founder",
        amount: 150,
        currency: "EUR",
        startsAt: timestamp,
        endsAt: "2027-01-01T00:00:00.000Z",
        createdBy: "founder",
        createdAt: timestamp
      }, { type: "founder", id: "founder" }),
      (error: unknown) => error instanceof ControlStoreError && error.code === "BUDGET_PERIOD_IMMUTABLE"
    );
  } finally {
    db.close();
  }
});

test("budget reservations prevent overspend and release restores availability", () => {
  const db = setup();
  try {
    const reservation = reserveActionBudget(db, {
      groupId: randomUUID(),
      operationId: action().operationId,
      scope: action().scope,
      amount: 80,
      currency: "USD",
      actorId: "agent:release",
      reason: "Reserve deployment budget",
      occurredAt: timestamp
    });
    assert.equal(isBudgetAvailable(db, { ...action(), estimatedCost: { amount: 30, currency: "USD" } }, timestamp), false);
    releaseBudgetReservation(db, {
      groupId: reservation,
      actorId: "founder",
      reason: "Deployment cancelled",
      occurredAt: timestamp
    });
    assert.equal(isBudgetAvailable(db, { ...action(), estimatedCost: { amount: 30, currency: "USD" } }, timestamp), true);
  } finally {
    db.close();
  }
});

test("settlement commits actual spend and prevents exceeding remaining budget", () => {
  const db = setup();
  try {
    const groupId = reserveActionBudget(db, {
      groupId: randomUUID(),
      operationId: action().operationId,
      scope: action().scope,
      amount: 80,
      currency: "USD",
      actorId: "agent:release",
      reason: "Reserve deployment budget",
      occurredAt: timestamp
    });
    settleBudgetReservation(db, {
      groupId,
      actualAmount: 90,
      actorId: "billing-reconciler",
      reason: "Provider receipt",
      occurredAt: timestamp
    });
    assert.equal(isBudgetAvailable(db, { ...action(), estimatedCost: { amount: 11, currency: "USD" } }, timestamp), false);
  } finally {
    db.close();
  }
});

test("emergency stop overrides a matching grant and can be resumed by founder", () => {
  const db = setup();
  try {
    createPermissionGrant(db, permission(), { type: "founder", id: "founder" }, "Grant release permission");
    setEmergencyControl(db, {
      organizationId: "founder",
      state: "stopped",
      actorId: "founder",
      reason: "Incident containment",
      occurredAt: timestamp
    }, { type: "founder", id: "founder" });
    assert.equal(evaluateStoredPolicyAction(db, action(), {
      now: timestamp,
      budgetAvailable: true,
      emergencyStop: false
    }).code, "EMERGENCY_STOP");
    setEmergencyControl(db, {
      organizationId: "founder",
      state: "resumed",
      actorId: "founder",
      reason: "Incident resolved",
      occurredAt: "2026-12-05T00:30:00.000Z"
    }, { type: "founder", id: "founder" });
    assert.equal(evaluateStoredPolicyAction(db, action(), {
      now: "2026-12-05T00:30:00.000Z",
      budgetAvailable: true,
      emergencyStop: false
    }).code, "APPROVAL_REQUIRED");
  } finally {
    db.close();
  }
});

test("only founder authority can issue and revoke permission grants", () => {
  const db = setup();
  try {
    assert.throws(
      () => createPermissionGrant(db, permission(), { type: "agent", id: "agent:release" }, "Attempted self-grant"),
      (error: unknown) => error instanceof PolicyStoreError && error.code === "GRANT_ISSUER_UNAUTHORIZED"
    );
    createPermissionGrant(db, permission(), { type: "founder", id: "founder" }, "Grant release scope");
    revokePermissionGrant(db, {
      grantId: "grant:release",
      version: 1,
      reason: "Access review",
      occurredAt: timestamp
    }, { type: "founder", id: "founder" });
    const decision = evaluateStoredPolicyAction(db, action(), {
      now: timestamp,
      budgetAvailable: true,
      emergencyStop: false
    });
    assert.equal(decision.code, "NO_PERMISSION_GRANT");
  } finally {
    db.close();
  }
});

test("new permission grant versions supersede prior active versions", () => {
  const db = setup();
  try {
    createPermissionGrant(db, permission(), { type: "founder", id: "founder" }, "Initial grant");
    createPermissionGrant(db, { ...permission(), version: 2, riskCeiling: "critical" }, { type: "founder", id: "founder" }, "Broaden approved scope");
    const decision = evaluateStoredPolicyAction(db, action(), {
      now: timestamp,
      budgetAvailable: true,
      emergencyStop: false
    });
    assert.equal(decision.outcome, "approval_required");
    assert.equal(decision.matchedGrantId, "grant:release");
  } finally {
    db.close();
  }
});

test("renewing a permission grant appends a revocation for the prior version and preserves both versions", () => {
  const db = setup();
  try {
    createPermissionGrant(db, permission(), { type: "founder", id: "founder" }, "Initial repository grant");
    const renewedAt = "2026-12-06T00:00:00.000Z";
    createPermissionGrant(db, {
      ...permission(),
      version: 2,
      issuedAt: renewedAt,
      expiresAt: "2027-03-06T00:00:00.000Z"
    }, { type: "founder", id: "founder" }, "Founder renewed repository access");

    const events = db.prepare(
      "SELECT grant_version, event_type, actor_id, reason FROM permission_grant_events WHERE grant_id = ? ORDER BY sequence"
    ).all("grant:release") as Array<{ grant_version: number; event_type: string; actor_id: string; reason: string }>;
    assert.deepEqual(events.map(event => [event.grant_version, event.event_type]), [
      [1, "issued"],
      [1, "revoked"],
      [2, "issued"]
    ]);
    assert.equal(events[1]?.actor_id, "founder");
    assert.equal(events[1]?.reason, "Superseded by version 2");

    const decision = evaluateStoredPolicyAction(db, action(), {
      now: renewedAt,
      budgetAvailable: true,
      emergencyStop: false
    });
    assert.equal(decision.matchedGrantId, "grant:release");

    assert.throws(
      () => db.prepare("UPDATE permission_grants SET expires_at = ? WHERE id = ? AND version = 2")
        .run("2028-01-01T00:00:00.000Z", "grant:release")
    );
  } finally {
    db.close();
  }
});

test("approval requests are immutable and require separate founder decision", () => {
  const db = setup();
  try {
    const selfRequest = requestActionApproval(db, { ...approvalRequest(), requestedBy: "founder" }, { type: "founder", id: "founder" });
    assert.throws(
      () => decideActionApproval(db, {
        approvalId: selfRequest.id,
        decision: "approved",
        decidedBy: "founder",
        decidedAt: timestamp,
        reason: "Self approval"
      }, { type: "founder", id: "founder" }),
      (error: unknown) => error instanceof PolicyStoreError && error.code === "SELF_APPROVAL_DENIED"
    );
    const agentRequest = requestActionApproval(db, approvalRequest(), { type: "agent", id: "agent:release" });
    decideActionApproval(db, {
      approvalId: agentRequest.id,
      decision: "approved",
      decidedBy: "founder",
      decidedAt: timestamp,
      reason: "Independent founder approval"
    }, { type: "founder", id: "founder" });
    assert.throws(() => db.prepare("UPDATE approval_requests SET action_type='other' WHERE id=?").run(agentRequest.id));
  } finally {
    db.close();
  }
});

test("stored policy evaluation allows a consequential action only with matching approval", () => {
  const db = setup();
  try {
    createPermissionGrant(db, permission(), { type: "founder", id: "founder" }, "Grant release permission");
    const approval = requestActionApproval(db, approvalRequest(), { type: "agent", id: "agent:release" });
    const waiting = evaluateStoredPolicyAction(db, action(), {
      now: timestamp,
      budgetAvailable: true,
      emergencyStop: false,
      approvalId: approval.id
    });
    assert.equal(waiting.code, "APPROVAL_REQUIRED");
    decideActionApproval(db, {
      approvalId: approval.id,
      decision: "approved",
      decidedBy: "founder",
      decidedAt: timestamp,
      reason: "Approved exact release payload"
    }, { type: "founder", id: "founder" });
    const allowed = evaluateStoredPolicyAction(db, action(), {
      now: timestamp,
      budgetAvailable: true,
      emergencyStop: false,
      approvalId: approval.id
    });
    assert.equal(allowed.outcome, "allow");
  } finally {
    db.close();
  }
});

test("approved actions can be revoked before execution", () => {
  const db = setup();
  try {
    createPermissionGrant(db, permission(), { type: "founder", id: "founder" }, "Grant release permission");
    const approval = requestActionApproval(db, approvalRequest(), { type: "agent", id: "agent:release" });
    decideActionApproval(db, {
      approvalId: approval.id,
      decision: "approved",
      decidedBy: "founder",
      decidedAt: timestamp,
      reason: "Approved"
    }, { type: "founder", id: "founder" });
    revokeActionApproval(db, {
      approvalId: approval.id,
      reason: "Deployment window closed",
      occurredAt: "2026-12-05T00:30:00.000Z"
    }, { type: "founder", id: "founder" });
    const decision = evaluateStoredPolicyAction(db, action(), {
      now: "2026-12-05T00:30:00.000Z",
      budgetAvailable: true,
      emergencyStop: false,
      approvalId: approval.id
    });
    assert.equal(decision.code, "APPROVAL_DENIED");
  } finally {
    db.close();
  }
});

test("approval cannot be reused for a different payload or operation", () => {
  const db = setup();
  try {
    createPermissionGrant(db, permission(), { type: "founder", id: "founder" }, "Grant release permission");
    const approval = requestActionApproval(db, approvalRequest(), { type: "agent", id: "agent:release" });
    decideActionApproval(db, {
      approvalId: approval.id,
      decision: "approved",
      decidedBy: "founder",
      decidedAt: timestamp,
      reason: "Approved"
    }, { type: "founder", id: "founder" });
    const changed = { ...action(), payloadDigest: "f".repeat(64) };
    const decision = evaluateStoredPolicyAction(db, changed, {
      now: timestamp,
      budgetAvailable: true,
      emergencyStop: false,
      approvalId: approval.id
    });
    assert.equal(decision.code, "APPROVAL_PAYLOAD_MISMATCH");
  } finally {
    db.close();
  }
});

test("approval cannot authorize a higher or differently denominated estimated cost", () => {
  const db = setup();
  try {
    createPermissionGrant(db, permission(), { type: "founder", id: "founder" }, "Grant release permission");
    const approval = requestActionApproval(db, approvalRequest(), { type: "agent", id: "agent:release" });
    decideActionApproval(db, {
      approvalId: approval.id,
      decision: "approved",
      decidedBy: "founder",
      decidedAt: timestamp,
      reason: "Approve the exact deployment cost"
    }, { type: "founder", id: "founder" });

    const lowerCost = { ...action(), estimatedCost: { amount: 1, currency: "USD" } };
    const lowerDecision = evaluateStoredPolicyAction(db, lowerCost, {
      now: timestamp,
      budgetAvailable: true,
      emergencyStop: false,
      approvalId: approval.id
    });
    assert.equal(lowerDecision.outcome, "allow");

    const higherCost = { ...action(), estimatedCost: { amount: 20, currency: "USD" } };
    const higherDecision = evaluateStoredPolicyAction(db, higherCost, {
      now: timestamp,
      budgetAvailable: true,
      emergencyStop: false,
      approvalId: approval.id
    });
    assert.equal(higherDecision.code, "APPROVAL_PAYLOAD_MISMATCH");

    const differentCurrency = { ...action(), estimatedCost: { amount: 2, currency: "EUR" } };
    const currencyDecision = evaluateStoredPolicyAction(db, differentCurrency, {
      now: timestamp,
      budgetAvailable: true,
      emergencyStop: false,
      approvalId: approval.id
    });
    assert.equal(currencyDecision.code, "APPROVAL_PAYLOAD_MISMATCH");
  } finally {
    db.close();
  }
});

test("expired approvals cannot authorize an action", () => {
  const db = setup();
  try {
    createPermissionGrant(db, permission(), { type: "founder", id: "founder" }, "Grant release permission");
    const approval = requestActionApproval(db, approvalRequest(), { type: "agent", id: "agent:release" });
    decideActionApproval(db, {
      approvalId: approval.id,
      decision: "approved",
      decidedBy: "founder",
      decidedAt: timestamp,
      reason: "Approved"
    }, { type: "founder", id: "founder" });
    const decision = evaluateStoredPolicyAction(db, action(), {
      now: "2026-12-05T02:00:00.000Z",
      budgetAvailable: true,
      emergencyStop: false,
      approvalId: approval.id
    });
    assert.equal(decision.code, "APPROVAL_EXPIRED");
  } finally {
    db.close();
  }
});
