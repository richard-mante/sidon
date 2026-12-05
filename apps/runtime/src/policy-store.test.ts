import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import test from "node:test";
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

test("approval requests are immutable and require separate founder decision", () => {
  const db = setup();
  try {
    const request = requestActionApproval(db, { ...approvalRequest(), requestedBy: "founder" }, { type: "founder", id: "founder" });
    assert.throws(
      () => decideActionApproval(db, {
        approvalId: request.id,
        decision: "approved",
        decidedBy: "founder",
        decidedAt: timestamp,
        reason: "Self approval"
      }, { type: "founder", id: "founder" }),
      (error: unknown) => error instanceof PolicyStoreError && error.code === "SELF_APPROVAL_DENIED"
    );
    decideActionApproval(db, {
      approvalId: request.id,
      decision: "approved",
      decidedBy: "founder",
      decidedAt: timestamp,
      reason: "Release approved"
    }, { type: "founder", id: "founder" });
    assert.throws(() => db.prepare("UPDATE approval_requests SET action_type='other' WHERE id=?").run(request.id));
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
