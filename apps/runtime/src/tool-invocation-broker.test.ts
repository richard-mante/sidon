import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import test from "node:test";
import { z } from "zod";
import { createBudgetLimit, initializeControlStore, isBudgetAvailable, isBudgetReservationAvailable, reserveActionBudget, setEmergencyControl } from "./control-store.js";
import {
  createPermissionGrant,
  decideActionApproval,
  initializePolicyStore,
  requestActionApproval,
  revokePermissionGrant
} from "./policy-store.js";
import {
  beginToolInvocation,
  completeToolInvocation,
  evaluateAndRecordToolAuthorization,
  getToolAuthorization,
  getToolInvocationReceipt,
  initializeToolInvocationBroker,
  reconcileUnknownToolInvocation,
  recoverInterruptedToolInvocations,
  ToolAuthorizationError
} from "./tool-invocation-broker.js";
import { createActionPayloadDigest } from "./action-payload.js";

const now = "2026-12-14T10:00:00.000Z";
const founder = { type: "founder" as const, id: "founder" };
const payload = { repository: "sidon", paths: ["apps/runtime", "packages/domain"], depth: 2 };

function setup(options: { requiresApproval?: boolean; budget?: boolean } = {}) {
  const db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  initializePolicyStore(db);
  initializeControlStore(db);
  initializeToolInvocationBroker(db);
  if (options.budget !== false) {
    createBudgetLimit(db, {
      id: "budget:org",
      version: 1,
      scope: { organizationId: "founder" },
      scopeType: "organization",
      scopeId: "founder",
      amount: 100,
      currency: "USD",
      startsAt: "2026-12-14T00:00:00.000Z",
      endsAt: "2027-01-01T00:00:00.000Z",
      createdBy: founder.id,
      createdAt: now
    }, founder);
  }
  createPermissionGrant(db, {
    id: "grant:repo",
    version: 1,
    scope: { organizationId: "founder", ventureId: "sidon" },
    subjectType: "human",
    subjectId: "human:research",
    effect: "allow",
    actionTypes: ["repository.read"],
    toolRefs: ["repository.read"],
    riskCeiling: "low",
    environments: ["local"],
    requiresApproval: options.requiresApproval ?? false,
    issuedBy: founder.id,
    issuedAt: now,
    expiresAt: "2027-01-01T00:00:00.000Z"
  }, founder, "Authorize bounded repository reads");
  return db;
}

function request() {
  return {
    operationId: "00000000-0000-4000-8000-000000000001",
    scope: { organizationId: "founder", ventureId: "sidon" },
    actorType: "human" as const,
    actorId: "human:research",
    actionClass: "B" as const,
    actionType: "repository.read",
    toolRef: "repository.read",
    risk: "low" as const,
    environment: "local" as const,
    estimatedCost: { amount: 0, currency: "USD" },
    policyVersion: "1.0.0",
    requestedAt: now
  };
}

test("computes the digest from submitted payload and records an immutable allow decision", () => {
  const db = setup();
  try {
    const result = evaluateAndRecordToolAuthorization(db, {
      idempotencyKey: randomUUID(),
      request: request(),
      payload,
      now
    });
    assert.equal(result.decision.outcome, "allow");
    assert.equal(result.decision.code, "ALLOWED");
    assert.equal(result.payloadDigest, createActionPayloadDigest(payload));
    assert.deepEqual(getToolAuthorization(db, result.authorizationId), { ...result, replayed: true });
    assert.equal((db.prepare("SELECT COUNT(*) AS count FROM tool_action_authorization_events WHERE authorization_id = ?").get(result.authorizationId) as { count: number }).count, 1);
    assert.throws(
      () => db.prepare("UPDATE tool_action_authorizations SET outcome = 'deny' WHERE id = ?").run(result.authorizationId),
      /immutable/
    );
  } finally {
    db.close();
  }
});

test("approval is bound to the digest computed from the exact submitted payload", () => {
  const db = setup({ requiresApproval: true });
  try {
    const approvedPayload = { ...payload, paths: ["apps/runtime"] };
    const approval = requestActionApproval(db, {
      id: randomUUID(),
      operationId: request().operationId,
      scope: request().scope,
      requestedBy: "human:research",
      actionType: "repository.read",
      target: "SIDON repository",
      payloadDigest: createActionPayloadDigest(approvedPayload),
      expectedSideEffects: ["Read the approved repository paths"],
      estimatedCost: { amount: 0, currency: "USD" },
      policyVersion: "1.0.0",
      requestedAt: now,
      expiresAt: "2026-12-14T11:00:00.000Z"
    }, { type: "human", id: "human:research" });
    decideActionApproval(db, {
      approvalId: approval.id,
      decision: "approved",
      decidedBy: founder.id,
      decidedAt: now,
      reason: "Approved the limited path set"
    }, founder);

    const result = evaluateAndRecordToolAuthorization(db, {
      idempotencyKey: randomUUID(),
      request: request(),
      payload,
      approvalId: approval.id,
      now
    });
    assert.equal(result.decision.code, "APPROVAL_PAYLOAD_MISMATCH");
    assert.equal(result.decision.outcome, "deny");
  } finally {
    db.close();
  }
});

test("records denials when an emergency stop is active", () => {
  const db = setup();
  try {
    setEmergencyControl(db, {
      organizationId: "founder",
      state: "stopped",
      actorId: founder.id,
      reason: "Contain an incident",
      occurredAt: now
    }, founder);
    const result = evaluateAndRecordToolAuthorization(db, {
      idempotencyKey: randomUUID(),
      request: request(),
      payload,
      now
    });
    assert.equal(result.decision.code, "EMERGENCY_STOP");
    assert.equal(result.decision.outcome, "deny");
    assert.equal(getToolAuthorization(db, result.authorizationId)?.decision.code, "EMERGENCY_STOP");
  } finally {
    db.close();
  }
});

test("rejects reuse of authorization idempotency keys", () => {
  const db = setup();
  try {
    const idempotencyKey = randomUUID();
    evaluateAndRecordToolAuthorization(db, { idempotencyKey, request: request(), payload, now });
    assert.throws(
      () => evaluateAndRecordToolAuthorization(db, { idempotencyKey, request: request(), payload, now }),
      (error: unknown) => error instanceof ToolAuthorizationError && error.code === "IDEMPOTENCY_KEY_REUSED"
    );
    assert.equal((db.prepare("SELECT COUNT(*) AS count FROM tool_action_authorizations").get() as { count: number }).count, 1);
  } finally {
    db.close();
  }
});

test("rejects malformed payloads before creating an authorization record", () => {
  const db = setup();
  try {
    assert.throws(
      () => evaluateAndRecordToolAuthorization(db, {
        idempotencyKey: randomUUID(),
        request: request(),
        payload: { run: undefined },
        now
      })
    );
    assert.equal((db.prepare("SELECT COUNT(*) AS count FROM tool_action_authorizations").get() as { count: number }).count, 0);
  } finally {
    db.close();
  }
});


test("matching founder approval authorizes only the exact submitted payload digest", () => {
  const db = setup({ requiresApproval: true });
  try {
    const approval = requestActionApproval(db, {
      id: randomUUID(),
      operationId: request().operationId,
      scope: request().scope,
      requestedBy: "human:research",
      actionType: "repository.read",
      target: "SIDON repository",
      payloadDigest: createActionPayloadDigest(payload),
      expectedSideEffects: ["Read the approved repository paths"],
      estimatedCost: { amount: 0, currency: "USD" },
      policyVersion: "1.0.0",
      requestedAt: now,
      expiresAt: "2026-12-14T11:00:00.000Z"
    }, { type: "human", id: "human:research" });
    decideActionApproval(db, {
      approvalId: approval.id,
      decision: "approved",
      decidedBy: founder.id,
      decidedAt: now,
      reason: "Approved the exact repository scope"
    }, founder);

    const result = evaluateAndRecordToolAuthorization(db, {
      idempotencyKey: randomUUID(),
      request: request(),
      payload,
      approvalId: approval.id,
      now
    });
    assert.equal(result.decision.outcome, "allow");
    assert.equal(result.decision.code, "ALLOWED");
    const row = db.prepare("SELECT request_json FROM tool_action_authorizations WHERE id = ?")
      .get(result.authorizationId) as { request_json: string };
    const recordedRequest = JSON.parse(row.request_json) as Record<string, unknown>;
    assert.equal(recordedRequest.payloadDigest, result.payloadDigest);
    assert.equal("payload" in recordedRequest, false);
  } finally {
    db.close();
  }
});


test("records a budget denial even for explicitly zero-cost actions", () => {
  const db = setup({ budget: false });
  try {
    const result = evaluateAndRecordToolAuthorization(db, {
      idempotencyKey: randomUUID(),
      request: request(),
      payload,
      now
    });
    assert.equal(result.decision.code, "BUDGET_EXCEEDED");
    assert.equal(result.decision.outcome, "deny");
    assert.equal(getToolAuthorization(db, result.authorizationId)?.decision.code, "BUDGET_EXCEEDED");
  } finally {
    db.close();
  }
});

test("caller-supplied digest fields cannot override the broker-computed payload digest", () => {
  const db = setup();
  try {
    const untrustedRequest = { ...request(), payloadDigest: "f".repeat(64) };
    const result = evaluateAndRecordToolAuthorization(db, {
      idempotencyKey: randomUUID(),
      request: untrustedRequest,
      payload,
      now
    });
    assert.equal(result.decision.outcome, "allow");
    assert.equal(result.payloadDigest, createActionPayloadDigest(payload));
    assert.notEqual(result.payloadDigest, untrustedRequest.payloadDigest);
  } finally {
    db.close();
  }
});


test("invocation start revalidates policy and creates a one-time durable receipt", () => {
  const db = setup();
  try {
    const authorization = evaluateAndRecordToolAuthorization(db, {
      idempotencyKey: randomUUID(),
      request: request(),
      payload,
      now
    });
    const idempotencyKey = randomUUID();
    const started = beginToolInvocation(db, {
      authorizationId: authorization.authorizationId,
      payload,
      adapterRef: "repository.read",
      idempotencyKey,
      now
    });
    assert.equal(started.state, "started");
    assert.equal(started.dispatch, true);
    assert.equal(started.replayed, false);
    if (started.state !== "started") throw new Error("Expected invocation to start.");

    const replay = beginToolInvocation(db, {
      authorizationId: authorization.authorizationId,
      payload,
      adapterRef: "repository.read",
      idempotencyKey,
      now
    });
    assert.equal(replay.state, "started");
    assert.equal(replay.dispatch, false);
    assert.equal(replay.replayed, true);

    completeToolInvocation(db, {
      receiptId: started.receiptId,
      outcome: "succeeded",
      receipt: { provider: "local-read-adapter", filesRead: 4 },
      actorId: "adapter:repository.read",
      now: "2026-12-14T10:01:00.000Z"
    });
    assert.equal(getToolInvocationReceipt(db, started.receiptId)?.state, "succeeded");
    assert.throws(
      () => db.prepare("UPDATE tool_invocation_receipts SET receipt_json = '{}' WHERE id = ?").run(started.receiptId),
      /invalid tool invocation receipt state transition/
    );
    assert.throws(
      () => db.prepare("UPDATE tool_invocation_receipt_events SET payload_json = '{}' WHERE receipt_id = ?").run(started.receiptId),
      /append-only/
    );
    assert.throws(
      () => completeToolInvocation(db, {
        receiptId: started.receiptId,
        outcome: "succeeded",
        receipt: {},
        actorId: "adapter:repository.read",
        now: "2026-12-14T10:02:00.000Z"
      }),
      (error: unknown) => error instanceof ToolAuthorizationError && error.code === "INVOCATION_NOT_ACTIVE"
    );
  } finally {
    db.close();
  }
});

test("rechecks current grants immediately before invocation start", () => {
  const db = setup();
  try {
    const authorization = evaluateAndRecordToolAuthorization(db, {
      idempotencyKey: randomUUID(),
      request: request(),
      payload,
      now
    });
    revokePermissionGrant(db, {
      grantId: "grant:repo",
      version: 1,
      reason: "Permission withdrawn before dispatch",
      occurredAt: now
    }, founder);
    const result = beginToolInvocation(db, {
      authorizationId: authorization.authorizationId,
      payload,
      adapterRef: "repository.read",
      idempotencyKey: randomUUID(),
      now
    });
    assert.equal(result.state, "denied");
    assert.equal(result.dispatch, false);
    if (result.state === "denied") assert.equal(result.decision.code, "NO_PERMISSION_GRANT");
    assert.equal((db.prepare("SELECT COUNT(*) AS count FROM tool_invocation_receipts").get() as { count: number }).count, 0);
  } finally {
    db.close();
  }
});

test("payload and adapter references must match the original authorization", () => {
  const db = setup();
  try {
    const authorization = evaluateAndRecordToolAuthorization(db, {
      idempotencyKey: randomUUID(),
      request: request(),
      payload,
      now
    });
    assert.throws(
      () => beginToolInvocation(db, {
        authorizationId: authorization.authorizationId,
        payload: { ...payload, depth: 3 },
        adapterRef: "repository.read",
        idempotencyKey: randomUUID(),
        now
      }),
      { code: "ACTION_PAYLOAD_DIGEST_MISMATCH" }
    );
    assert.throws(
      () => beginToolInvocation(db, {
        authorizationId: authorization.authorizationId,
        payload,
        adapterRef: "deployment.create",
        idempotencyKey: randomUUID(),
        now
      }),
      { code: "ADAPTER_TOOL_MISMATCH" }
    );
    assert.equal((db.prepare("SELECT COUNT(*) AS count FROM tool_invocation_receipts").get() as { count: number }).count, 0);
  } finally {
    db.close();
  }
});

test("interrupted invocations become unknown and require explicit reconciliation", () => {
  const db = setup();
  try {
    const authorization = evaluateAndRecordToolAuthorization(db, {
      idempotencyKey: randomUUID(),
      request: request(),
      payload,
      now
    });
    const idempotencyKey = randomUUID();
    const started = beginToolInvocation(db, {
      authorizationId: authorization.authorizationId,
      payload,
      adapterRef: "repository.read",
      idempotencyKey,
      now
    });
    if (started.state !== "started") throw new Error("Expected invocation to start.");

    assert.equal(recoverInterruptedToolInvocations(db, "2026-12-14T10:05:00.000Z"), 1);
    assert.equal(getToolInvocationReceipt(db, started.receiptId)?.state, "unknown");

    const replay = beginToolInvocation(db, {
      authorizationId: authorization.authorizationId,
      payload,
      adapterRef: "repository.read",
      idempotencyKey,
      now: "2026-12-14T10:06:00.000Z"
    });
    assert.equal(replay.state, "unknown");
    assert.equal(replay.dispatch, false);

    reconcileUnknownToolInvocation(db, {
      receiptId: started.receiptId,
      outcome: "succeeded",
      receipt: { reconciledFrom: "provider-audit", providerOperationId: "op-123" },
      reconciledBy: { type: "founder", id: founder.id },
      reason: "Confirmed completion in the adapter's durable operation log",
      now: "2026-12-14T10:07:00.000Z"
    });
    assert.equal(getToolInvocationReceipt(db, started.receiptId)?.state, "succeeded");
  } finally {
    db.close();
  }
});


test("uses the run's active reservation instead of double-counting reserved budget", () => {
  const db = setup();
  try {
    const actionRequest = { ...request(), estimatedCost: { amount: 2, currency: "USD" } };
    const groupId = reserveActionBudget(db, {
      groupId: randomUUID(),
      operationId: actionRequest.operationId,
      scope: actionRequest.scope,
      amount: 100,
      currency: "USD",
      actorId: "worker:run-1",
      reason: "Reserve the approved agent run ceiling",
      occurredAt: now
    });
    assert.equal(isBudgetAvailable(db, actionRequest, now), false);
    assert.equal(isBudgetReservationAvailable(db, { ...actionRequest, groupId }, now), true);

    const result = evaluateAndRecordToolAuthorization(db, {
      idempotencyKey: randomUUID(),
      request: actionRequest,
      payload,
      budgetReservationGroupId: groupId,
      now
    });
    assert.equal(result.decision.outcome, "allow");
  } finally {
    db.close();
  }
});


test("human actions cannot borrow an agent run's reserved budget group", () => {
  const db = setup();
  try {
    assert.throws(
      () => evaluateAndRecordToolAuthorization(db, {
        idempotencyKey: randomUUID(),
        request: request(),
        payload,
        budgetReservationGroupId: randomUUID(),
        now
      }),
      { code: "UNEXPECTED_BUDGET_RESERVATION" }
    );
    assert.equal((db.prepare("SELECT COUNT(*) AS count FROM tool_action_authorizations").get() as { count: number }).count, 0);
  } finally {
    db.close();
  }
});

import { dispatchAuthorizedToolInvocation, ToolAdapterRegistry } from "./tool-adapter-registry.js";

test("dispatches a registered idempotent adapter once and returns the durable receipt on replay", async () => {
  const db = setup();
  try {
    const authorization = evaluateAndRecordToolAuthorization(db, {
      idempotencyKey: randomUUID(),
      request: request(),
      payload,
      now
    });
    const registry = new ToolAdapterRegistry();
    let calls = 0;
    registry.register({
      ref: "repository.read",
      version: "1.0.0",
      idempotency: "required",
      inputSchema: z.object({
        repository: z.string(),
        paths: z.array(z.string()),
        depth: z.number()
      }).strict(),
      invoke: async (input, context) => {
        calls += 1;
        assert.equal(context.authorizationId, authorization.authorizationId);
        assert.ok(context.idempotencyKey);
        assert.deepEqual(input, payload);
        return { outcome: "succeeded" as const, receipt: { filesInspected: 3 } };
      }
    });

    const idempotencyKey = randomUUID();
    const first = await dispatchAuthorizedToolInvocation(db, registry, {
      authorizationId: authorization.authorizationId,
      payload,
      idempotencyKey,
      now
    });
    assert.equal(first.state, "succeeded");
    assert.equal(calls, 1);

    const second = await dispatchAuthorizedToolInvocation(db, registry, {
      authorizationId: authorization.authorizationId,
      payload,
      idempotencyKey,
      now
    });
    assert.equal(second.state, "replayed");
    assert.equal(calls, 1);
  } finally {
    db.close();
  }
});

test("adapter exceptions become unknown receipts and are not automatically replayed", async () => {
  const db = setup();
  try {
    const authorization = evaluateAndRecordToolAuthorization(db, {
      idempotencyKey: randomUUID(),
      request: request(),
      payload,
      now
    });
    const registry = new ToolAdapterRegistry();
    let calls = 0;
    registry.register({
      ref: "repository.read",
      version: "1.0.0",
      idempotency: "required",
      inputSchema: z.object({
        repository: z.string(),
        paths: z.array(z.string()),
        depth: z.number()
      }).strict(),
      invoke: async () => {
        calls += 1;
        throw new Error("connection lost after request submission");
      }
    });
    const idempotencyKey = randomUUID();
    const first = await dispatchAuthorizedToolInvocation(db, registry, {
      authorizationId: authorization.authorizationId,
      payload,
      idempotencyKey,
      now
    });
    assert.equal(first.state, "unknown");
    const second = await dispatchAuthorizedToolInvocation(db, registry, {
      authorizationId: authorization.authorizationId,
      payload,
      idempotencyKey,
      now
    });
    assert.equal(second.state, "replayed");
    assert.equal(calls, 1);
  } finally {
    db.close();
  }
});

test("adapter schemas cannot silently normalize an already-authorized payload", async () => {
  const db = setup();
  try {
    const authorization = evaluateAndRecordToolAuthorization(db, {
      idempotencyKey: randomUUID(),
      request: request(),
      payload,
      now
    });
    const registry = new ToolAdapterRegistry();
    registry.register({
      ref: "repository.read",
      version: "1.0.0",
      idempotency: "required",
      inputSchema: z.object({
        repository: z.string(),
        paths: z.array(z.string()),
        depth: z.number(),
        mode: z.string().default("safe")
      }).strict(),
      invoke: async () => {
        throw new Error("Must not be called");
      }
    });
    await assert.rejects(
      dispatchAuthorizedToolInvocation(db, registry, {
        authorizationId: authorization.authorizationId,
        payload,
        idempotencyKey: randomUUID(),
        now
      }),
      { code: "ADAPTER_INPUT_NORMALIZATION" }
    );
    assert.equal((db.prepare("SELECT COUNT(*) AS count FROM tool_invocation_receipts").get() as { count: number }).count, 0);
  } finally {
    db.close();
  }
});
