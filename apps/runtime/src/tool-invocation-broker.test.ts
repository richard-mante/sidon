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
  authorizeRepositoryInventory,
  authorizeRepositoryRead,
  beginToolInvocation,
  completeToolInvocation,
  createToolInvocationPayloadDigest,
  evaluateAndRecordToolAuthorization,
  getToolAuthorization,
  getToolInvocationReceipt,
  initializeToolInvocationBroker,
  reconcileUnknownToolInvocation,
  recoverInterruptedToolInvocations,
  ToolAuthorizationError
} from "./tool-invocation-broker.js";
import { dispatchAuthorizedToolInvocation, ToolAdapterRegistry } from "./tool-adapter-registry.js";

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


function authorize(
  db: Database.Database,
  input: Omit<Parameters<typeof evaluateAndRecordToolAuthorization>[1], "adapterVersion">
) {
  return evaluateAndRecordToolAuthorization(db, { ...input, adapterVersion: "1.0.0" });
}

test("repository inventory requires a started authorized agent receipt and bounded limits", () => {
  const db = setup();
  try {
    assert.throws(
      () => authorizeRepositoryInventory(db, {
        invocationId: randomUUID(),
        organizationId: "founder",
        ventureId: "sidon",
        projectId: "project",
        rootId: "root",
        rootVersion: 1,
        maxDepth: 8,
        maxEntries: 5000,
        now
      }),
      (error: unknown) => error instanceof ToolAuthorizationError &&
        error.code === "REPOSITORY_INVENTORY_INVOCATION_NOT_ACTIVE"
    );
    assert.throws(
      () => authorizeRepositoryInventory(db, {
        invocationId: randomUUID(),
        organizationId: "founder",
        ventureId: "sidon",
        projectId: "project",
        rootId: "root",
        rootVersion: 1,
        maxDepth: 9,
        maxEntries: 5000,
        now
      }),
      (error: unknown) => error instanceof ToolAuthorizationError &&
        error.code === "INVALID_REPOSITORY_INVENTORY_SCOPE"
    );
  } finally {
    db.close();
  }
});

test("repository reads require a started authorized agent receipt", () => {
  const db = setup();
  try {
    assert.throws(
      () => authorizeRepositoryRead(db, {
        invocationId: randomUUID(),
        organizationId: "founder",
        ventureId: "sidon",
        projectId: "project",
        rootId: "root",
        rootVersion: 1,
        relativePath: "src/index.ts",
        maxBytes: 1024,
        now
      }),
      (error: unknown) => error instanceof ToolAuthorizationError &&
        error.code === "REPOSITORY_INVOCATION_NOT_ACTIVE"
    );
  } finally {
    db.close();
  }
});

test("repository read authorization rejects incomplete or mismatched project scope", () => {
  const db = setup();
  try {
    assert.throws(
      () => authorizeRepositoryRead(db, {
        invocationId: randomUUID(),
        organizationId: "founder",
        ventureId: "sidon",
        projectId: "",
        rootId: "root",
        rootVersion: 1,
        relativePath: "src/index.ts",
        maxBytes: 1024,
        now
      }),
      (error: unknown) => error instanceof ToolAuthorizationError &&
        error.code === "INVALID_REPOSITORY_READ_SCOPE"
    );
  } finally {
    db.close();
  }
});

test("repository broker authorization binds reads to the exact approved path and root", () => {
  const db = setup();
  try {
    const authorizationId = randomUUID();
    const receiptId = randomUUID();
    const operationId = randomUUID();
    const approvedPayload = {
      organizationId: "founder",
      ventureId: "sidon",
      projectId: "project",
      rootId: "root-approved",
      rootVersion: 3,
      relativePath: "src/safe.ts",
      maxBytes: 1024
    };
    const digest = "a".repeat(64);
    const actionRequest = {
      operationId,
      scope: { organizationId: "founder", ventureId: "sidon", projectId: "project" },
      agentRunId: "run-1",
      actorType: "agent",
      actorId: "agent-1",
      actionClass: "B",
      actionType: "repository.read",
      toolRef: "repository.read",
      risk: "low",
      environment: "local",
      payloadDigest: digest,
      estimatedCost: { amount: 0, currency: "USD" },
      policyVersion: "1.0.0",
      requestedAt: now
    };
    db.prepare(`
      INSERT INTO tool_action_authorizations(
        id, idempotency_key, operation_id, organization_id, venture_id,
        actor_type, actor_id, tool_ref, adapter_version, action_type,
        payload_digest, payload_json, policy_version, approval_id,
        budget_reservation_group_id, request_json, outcome, decision_json,
        requested_at, evaluated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, 'allow', ?, ?, ?)
    `).run(
      authorizationId, randomUUID(), operationId, "founder", "sidon",
      "agent", "agent-1", "repository.read", "1.0.0", "repository.read",
      digest, JSON.stringify({ adapterRef: "repository.read", adapterVersion: "1.0.0", payload: approvedPayload }),
      "1.0.0", randomUUID(), JSON.stringify(actionRequest), JSON.stringify({ outcome: "allow", code: "ALLOWED" }),
      now, now
    );
    db.prepare(`
      INSERT INTO tool_invocation_receipts(
        id, authorization_id, idempotency_key, adapter_ref, adapter_version,
        payload_digest, state, receipt_json, error_code, started_at, completed_at
      ) VALUES (?, ?, ?, 'repository.read', '1.0.0', ?, 'started', NULL, NULL, ?, NULL)
    `).run(receiptId, authorizationId, randomUUID(), digest, now);

    assert.throws(
      () => authorizeRepositoryRead(db, {
        invocationId: receiptId,
        organizationId: "founder",
        ventureId: "sidon",
        projectId: "project",
        rootId: "root-approved",
        rootVersion: 3,
        relativePath: "src/other.ts",
        maxBytes: 1024,
        now
      }),
      (error: unknown) => error instanceof ToolAuthorizationError &&
        error.code === "REPOSITORY_READ_PAYLOAD_MISMATCH"
    );
  } finally {
    db.close();
  }
});

test("computes the digest from submitted payload and records an immutable allow decision", () => {
  const db = setup();
  try {
    const result = authorize(db, {
      idempotencyKey: randomUUID(),
      request: request(),
      payload,
      now
    });
    assert.equal(result.decision.outcome, "allow");
    assert.equal(result.decision.code, "ALLOWED");
    assert.equal(result.payloadDigest, createToolInvocationPayloadDigest("repository.read", "1.0.0", payload));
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
      payloadDigest: createToolInvocationPayloadDigest("repository.read", "1.0.0", approvedPayload),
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

    const result = authorize(db, {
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
    const result = authorize(db, {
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
    authorize(db, { idempotencyKey, request: request(), payload, now });
    assert.throws(
      () => authorize(db, { idempotencyKey, request: request(), payload, now }),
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
      () => authorize(db, {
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
      payloadDigest: createToolInvocationPayloadDigest("repository.read", "1.0.0", payload),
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

    const result = authorize(db, {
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
    const result = authorize(db, {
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
    const result = authorize(db, {
      idempotencyKey: randomUUID(),
      request: untrustedRequest,
      payload,
      now
    });
    assert.equal(result.decision.outcome, "allow");
    assert.equal(result.payloadDigest, createToolInvocationPayloadDigest("repository.read", "1.0.0", payload));
    assert.notEqual(result.payloadDigest, untrustedRequest.payloadDigest);
  } finally {
    db.close();
  }
});


test("invocation start revalidates policy and creates a one-time durable receipt", () => {
  const db = setup();
  try {
    const authorization = authorize(db, {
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
      adapterVersion: "1.0.0",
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
      adapterVersion: "1.0.0",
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
    const authorization = authorize(db, {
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
      adapterVersion: "1.0.0",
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
    const authorization = authorize(db, {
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
        adapterVersion: "1.0.0",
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
        adapterVersion: "1.0.0",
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
    const authorization = authorize(db, {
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
      adapterVersion: "1.0.0",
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
      adapterVersion: "1.0.0",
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

    const result = authorize(db, {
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
      () => authorize(db, {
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


test("returns transient adapter output without persisting it in the durable receipt", async () => {
  const db = setup();
  try {
    const authorized = authorize(db, {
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
        depth: z.number()
      }).strict(),
      invoke: async () => ({
        outcome: "succeeded" as const,
        receipt: { filesRead: 1 },
        output: { text: "transient source content" }
      })
    });
    const result = await dispatchAuthorizedToolInvocation(db, registry, {
      authorizationId: authorized.authorizationId,
      payload,
      idempotencyKey: randomUUID(),
      now
    });
    assert.equal(result.state, "succeeded");
    if (result.state !== "succeeded") throw new Error("Expected successful invocation.");
    assert.deepEqual(result.output, { text: "transient source content" });
    const stored = db.prepare("SELECT receipt_json FROM tool_invocation_receipts").get() as { receipt_json: string };
    assert.equal(stored.receipt_json.includes("transient source content"), false);
    assert.equal(stored.receipt_json.includes("filesRead"), true);
  } finally {
    db.close();
  }
});

test("rejects adapter version drift before creating an invocation receipt", async () => {
  const db = setup();
  try {
    const authorization = authorize(db, {
      idempotencyKey: randomUUID(),
      request: request(),
      payload,
      now
    });
    const registry = new ToolAdapterRegistry();
    registry.register({
      ref: "repository.read",
      version: "2.0.0",
      idempotency: "required",
      inputSchema: z.object({
        repository: z.string(),
        paths: z.array(z.string()),
        depth: z.number()
      }).strict(),
      invoke: async () => {
        throw new Error("Must not be invoked");
      }
    });
    await assert.rejects(
      dispatchAuthorizedToolInvocation(db, registry, {
        authorizationId: authorization.authorizationId,
        payload,
        idempotencyKey: randomUUID(),
        now
      }),
      { code: "ADAPTER_VERSION_MISMATCH" }
    );
    assert.equal((db.prepare("SELECT COUNT(*) AS count FROM tool_invocation_receipts").get() as { count: number }).count, 0);
  } finally {
    db.close();
  }
});
