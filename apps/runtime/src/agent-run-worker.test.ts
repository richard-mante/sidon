import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import test from "node:test";
import { z } from "zod";
import { createOrganization, createVenture, initializeOrganizationStore } from "./organization-store.js";
import { createProject, initializeProjectStore } from "./project-store.js";
import { createOperation, getOperation, initializeOperationStore } from "./operation-store.js";
import { createBudgetLimit, initializeControlStore, setEmergencyControl } from "./control-store.js";
import { createPermissionGrant, initializePolicyStore } from "./policy-store.js";
import { initializeAgentRegistry, registerAgentProfile, recordAgentEvaluation, transitionAgentLifecycle } from "./agent-registry.js";
import { assignAgentModelProfile, createModelProfile, initializeModelHubStore, resolveAgentModelProfile } from "./model-hub-store.js";
import { createAgentAssignment, decideAgentAssignment, initializeAgentExecutionStore, AgentExecutionError } from "./agent-execution-store.js";
import { createAgentRun, initializeAgentRunStore, migrateAgentRunModelRouting, getAgentRun, listAgentRunEvents, listQueuedAgentRuns } from "./agent-run-store.js";
import { evaluateAndRecordToolAuthorization, beginToolInvocation, initializeToolInvocationBroker } from "./tool-invocation-broker.js";
import { dispatchAuthorizedToolInvocation, ToolAdapterRegistry } from "./tool-adapter-registry.js";
import {
  AgentRunWorkerError,
  claimAgentRun,
  heartbeatAgentRunLease,
  initializeAgentRunWorkerStore,
  recoverExpiredAgentRunLease,
  recoverExpiredAgentRunLeases,
  assertAgentRunActiveForRepositoryRead,
  submitAgentRunForVerification,
  recordAgentRunVerification,
  interruptAgentRunLease,
  recordAgentRunCheckpoint,
  getLatestAgentRunCheckpoint,
  requestAgentRunCancellation,
  resumeInterruptedAgentRun
} from "./agent-run-worker.js";
import { runNextQueuedAgentRun } from "./agent-run-executor.js";

const now = "2026-12-13T20:00:00.000Z";
const founder = { type: "founder" as const, id: "founder:local" };
const criteria = [{
  id: "deliverable",
  description: "Produce a reviewed deliverable with evidence",
  mandatory: true,
  verificationMethod: "human" as const,
  evidenceType: "review-report"
}];

function setup(options: { budget?: boolean; grant?: boolean; approvalRequired?: boolean; grantEnvironment?: string; projectId?: string; profileProjectIds?: string[]; operationStatus?: "classified" | "ready"; maxCost?: number } = {}) {
  const db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  initializeOrganizationStore(db);
  initializeProjectStore(db);
  initializeOperationStore(db);
  initializeAgentRegistry(db);
  initializeModelHubStore(db);
  initializeAgentExecutionStore(db);
  initializeControlStore(db);
  initializePolicyStore(db);
  initializeAgentRunStore(db);
  migrateAgentRunModelRouting(db);
  initializeAgentRunWorkerStore(db);
  initializeToolInvocationBroker(db);

  const organization = createOrganization(db, { name: "SIDON Worker Test", slug: "sidon-worker-test" }, founder, now);
  const venture = createVenture(db, {
    organizationId: organization.id, name: "Worker Test Venture", slug: "worker-test-venture"
  }, founder, now);
  const ventureScope = {
    organizationId: organization.id,
    ventureId: venture.id
  };
  const project = options.projectId ? createProject(db, {
    scope: ventureScope,
    name: `Project ${options.projectId}`,
    slug: options.projectId.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
  }, founder.id, now) : undefined;
  const scope = {
    ...ventureScope,
    ...(project ? { projectId: project.id } : {})
  };
  const operationResult = createOperation(db, {
    scope,
    objective: "Inspect a repository and produce an evidence-backed report",
    category: "research",
    priority: "normal",
    requestedBy: founder.id,
    idempotencyKey: randomUUID()
  }, now);
  db.prepare("UPDATE operations SET status = ?, risk = 'low', procedure_id = 'research.test-sop', procedure_version = '1.0.0', acceptance_criteria_json = ? WHERE id = ?")
    .run(options.operationStatus ?? "ready", JSON.stringify(criteria), operationResult.operation.id);

  registerAgentProfile(db, {
    agentId: "agent:research",
    profileVersion: 1,
    name: "Research Analyst",
    role: "research-analyst",
    lifecycle: "proposed",
    scope: {
      organizationId: organization.id,
      ventureIds: [venture.id],
      projectIds: project && options.projectId && options.profileProjectIds?.includes(options.projectId) ? [project.id] : []
    },
    skills: [],
    knowledgeCollectionRefs: [],
    procedureRefs: [],
    toolRefs: ["repository.read", "repository.inventory"],
    permissionGrantRefs: ["grant:repository.read"],
    learningObjectives: ["Produce evidence-backed research"],
    budgetPolicyRef: "budget:research",
    createdBy: founder.id,
    createdAt: now,
    updatedAt: now
  });
  transitionAgentLifecycle(db, {
    agentId: "agent:research", profileVersion: 1, target: "evaluating",
    actorId: "sidon:agent-readiness-evaluator", reason: "Prepare active worker fixture", occurredAt: now
  });
  recordAgentEvaluation(db, {
    id: randomUUID(), agentId: "agent:research", profileVersion: 1,
    suiteRef: "sidon.agent-readiness.v1", passed: true,
    checks: [{ id: "fixture-ready", label: "Fixture readiness", passed: true, blocking: true, detail: "The test fixture is ready." }],
    evaluatedAt: now, evaluatorId: "sidon:agent-readiness-evaluator",
    reportRef: "sidon:agent-evaluation:worker-fixture", limitations: []
  });
  transitionAgentLifecycle(db, {
    agentId: "agent:research", profileVersion: 1, target: "active",
    actorId: founder.id, reason: "Activate test fixture after passing evaluation", occurredAt: now,
    guards: { evaluationPassed: true, authorized: true }
  });

  if (options.grant !== false) {
    createPermissionGrant(db, {
      id: "grant:repository.read",
      version: 1,
      scope,
      subjectType: "agent",
      subjectId: "agent:research",
      effect: "allow",
      actionTypes: ["repository.read", "repository.inventory"],
      toolRefs: ["repository.read", "repository.inventory"],
      riskCeiling: "critical",
      environments: [options.grantEnvironment ?? "local"],
      requiresApproval: options.approvalRequired ?? false,
      issuedBy: founder.id,
      issuedAt: now,
      expiresAt: "2027-01-01T00:00:00.000Z"
    }, founder, "Authorize bounded repository read access in the test fixture.");
  }
  if (options.budget !== false) {
    createBudgetLimit(db, {
      id: "budget:venture",
      version: 1,
      scope,
      scopeType: "venture",
      scopeId: venture.id,
      amount: 50,
      currency: "USD",
      startsAt: "2026-12-13T00:00:00.000Z",
      endsAt: "2027-01-01T00:00:00.000Z",
      createdBy: founder.id,
      createdAt: now
    }, founder);
  }

  const { assignment } = createAgentAssignment(db, {
    scope,
    operationId: operationResult.operation.id,
    agentId: "agent:research",
    profileVersion: 1,
    objective: "Inspect the approved repository and produce a cited findings brief",
    inputRefs: ["repository://workspace/project"],
    dependsOnAssignmentIds: [],
    acceptanceCriteria: criteria,
    allowedToolRefs: ["repository.read", "repository.inventory"],
    permissionGrantRefs: ["grant:repository.read"],
    budgetPolicyRef: "budget:research",
    limits: {
      maxAttempts: 2,
      maxDurationSeconds: 3600,
      maxCost: { amount: options.maxCost ?? 5, currency: "USD" }
    },
    idempotencyKey: randomUUID()
  }, founder.id, now);
  decideAgentAssignment(db, {
    scope,
    assignmentId: assignment.id,
    expectedVersion: 1,
    decision: "approve",
    reason: "Approve the bounded, read-only repository inspection."
  }, founder.id, now);
  const queued = createAgentRun(db, {
    scope, assignmentId: assignment.id, idempotencyKey: randomUUID()
  }, founder, now);
  return { db, scope, assignmentId: assignment.id, runId: queued.run.id };
}

test("run queue rejects an assignment whose pinned agent profile is no longer active", () => {
  const { db, scope, assignmentId } = setup();
  try {
    transitionAgentLifecycle(db, {
      agentId: "agent:research", profileVersion: 1, target: "suspended",
      actorId: founder.id, reason: "Suspend the agent before a new run is queued.", occurredAt: now,
      guards: { authorized: true }
    });
    assert.throws(
      () => createAgentRun(db, { scope, assignmentId, taskType: "planning", idempotencyKey: randomUUID() }, founder, now),
      (error: unknown) => error instanceof AgentExecutionError && error.code === "AGENT_NOT_ACTIVE"
    );
  } finally {
    db.close();
  }
});

test("founder cancellation immediately terminates queued runs and appends an event", () => {
  const { db, scope, runId } = setup();
  try {
    const result = requestAgentRunCancellation(db, {
      runId, scope, requestedBy: founder.id, reason: "No longer needed."
    }, "2026-12-13T20:00:01.000Z");
    assert.equal(result.run.status, "cancelled");
    assert.equal(result.run.startedAt, undefined);
    assert.equal(result.run.finishedAt, "2026-12-13T20:00:01.000Z");
    assert.equal(listAgentRunEvents(db, runId).at(-1)?.eventType, "agent.run.cancelled");
    assert.throws(
      () => claimAgentRun(db, { runId, scope, workerId: "worker:cancelled", leaseSeconds: 30 }, "2026-12-13T20:00:02.000Z"),
      (error: unknown) => error instanceof AgentRunWorkerError && error.code === "RUN_NOT_QUEUED"
    );
  } finally {
    db.close();
  }
});

test("running cancellation aborts execution and closes the lease as cancelled", async () => {
  const { db, scope, runId } = setup();
  let markStarted!: () => void;
  const started = new Promise<void>(resolve => { markStarted = resolve; });
  try {
    const running = runNextQueuedAgentRun(db, {
      workerId: "worker:founder-cancel",
      leaseSeconds: 120,
      heartbeatIntervalMs: 100,
      execute: async context => {
        markStarted();
        await new Promise<void>(resolve => {
          if (context.signal.aborted) resolve();
          else context.signal.addEventListener("abort", () => resolve(), { once: true });
        });
        return { summary: "Must not be handed off.", evidenceRefs: [] };
      },
      invokeTool: async () => { throw new Error("Cancellation must prevent tool invocation."); }
    });
    await started;
    const requested = requestAgentRunCancellation(db, {
      runId, scope, requestedBy: founder.id, reason: "Stop this run."
    }, "2026-12-13T20:00:01.000Z");
    assert.equal(requested.run.status, "running");
    const result = await running;
    assert.equal(result.state, "cancelled");
    assert.equal(getAgentRun(db, runId)?.status, "cancelled");
    const events = listAgentRunEvents(db, runId).map(event => event.eventType);
    assert.ok(events.includes("agent.run.cancellation_requested"));
    assert.ok(events.includes("agent.run.cancelled"));
    const lease = db.prepare("SELECT released_at FROM agent_run_leases WHERE run_id = ?").get(runId) as { released_at: string | null };
    assert.ok(lease.released_at);
  } finally {
    db.close();
  }
});

test("queued run polling is bounded and excludes claimed runs", () => {
  const { db, runId } = setup();
  try {
    const queued = listQueuedAgentRuns(db, 1);
    assert.equal(queued.length, 1);
    assert.equal(queued[0]?.id, runId);
    claimAgentRun(db, { runId, scope: queued[0]!.scope, workerId: "worker:queue-poll", leaseSeconds: 120 }, now);
    assert.deepEqual(listQueuedAgentRuns(db, 10), []);
    assert.throws(() => listQueuedAgentRuns(db, 0), /between 1 and 100/);
  } finally {
    db.close();
  }
});

test("queued run SQL filters skip unsupported backlog without starving configured work", () => {
  const { db, scope, assignmentId } = setup();
  try {
    const profile = createModelProfile(db, {
      id: "planning-filter-profile",
      name: "Planning Filter Profile",
      modelId: "ollama/qwen3:8b",
      taskTypes: ["planning"],
      timeoutMs: 60_000
    }, founder.id, now);
    assignAgentModelProfile(db, {
      taskType: "planning",
      modelProfileId: profile.id,
      modelProfileVersion: profile.version,
      scope: { organizationId: scope.organizationId, ventureId: scope.ventureId, agentId: "agent:research" }
    }, founder.id, now);

    const configured = createAgentRun(db, {
      scope,
      assignmentId,
      taskType: "planning",
      idempotencyKey: randomUUID()
    }, founder, "2026-12-13T20:01:00.000Z");
    createAgentRun(db, {
      scope,
      assignmentId,
      taskType: "agentic_coding",
      idempotencyKey: randomUUID()
    }, founder, "2026-12-13T20:02:00.000Z");

    const filtered = listQueuedAgentRuns(db, 10, {
      taskTypes: ["planning"],
      requirePinnedModelProfile: true
    });
    assert.deepEqual(filtered.map(run => run.id), [configured.run.id]);
  } finally {
    db.close();
  }
});

test("model worker leaves unconfigured and unsupported queued runs untouched", async () => {
  const unconfigured = setup();
  try {
    const result = await runNextQueuedAgentRun(unconfigured.db, {
      workerId: "worker:model-filter",
      supportedTaskTypes: ["planning"],
      requirePinnedModelProfile: true,
      execute: async () => ({ summary: "must not run", evidenceRefs: [] }),
      invokeTool: async () => { throw new Error("must not invoke tools"); }
    });
    assert.equal(result.state, "idle");
    assert.deepEqual(result.skipped, []);
    assert.equal(getAgentRun(unconfigured.db, unconfigured.runId)?.status, "queued");
  } finally {
    unconfigured.db.close();
  }

  const unsupported = setup();
  try {
    const result = await runNextQueuedAgentRun(unsupported.db, {
      workerId: "worker:model-filter",
      supportedTaskTypes: ["agentic_coding"],
      requirePinnedModelProfile: true,
      execute: async () => ({ summary: "must not run", evidenceRefs: [] }),
      invokeTool: async () => { throw new Error("must not invoke tools"); }
    });
    assert.equal(result.state, "idle");
    assert.deepEqual(result.skipped, []);
    assert.equal(getAgentRun(unsupported.db, unsupported.runId)?.status, "queued");
  } finally {
    unsupported.db.close();
  }
});

test("worker waits for an aborted executor to unwind before returning", async () => {
  const { db, runId } = setup();
  const controller = new AbortController();
  let markStarted!: () => void;
  const started = new Promise<void>(resolve => { markStarted = resolve; });
  let executorSettled = false;
  try {
    const running = runNextQueuedAgentRun(db, {
      workerId: "worker:abort-unwind",
      signal: controller.signal,
      execute: async context => {
        markStarted();
        await new Promise<void>(resolve => {
          if (context.signal.aborted) resolve();
          else context.signal.addEventListener("abort", () => resolve(), { once: true });
        });
        executorSettled = true;
        return { summary: "Cancelled before completion.", evidenceRefs: [] };
      },
      invokeTool: async () => { throw new Error("No tool call expected."); }
    });
    await started;
    controller.abort(new Error("Test shutdown"));
    const result = await running;
    assert.equal(result.state, "interrupted");
    assert.equal(result.runId, runId);
    assert.equal(executorSettled, true);
  } finally {
    db.close();
  }
});

test("worker checkpoints are durable, sequenced, integrity checked and append-only", async () => {
  const { db, runId } = setup();
  try {
    const result = await runNextQueuedAgentRun(db, {
      workerId: "worker:checkpoint",
      leaseSeconds: 120,
      heartbeatIntervalMs: 1000,
      execute: async context => {
        const checkpoint = context.checkpoint({
          version: 1,
          phase: "test",
          completedSteps: ["inventory", "read"],
          evidenceRefs: ["receipt:one"]
        });
        assert.equal(checkpoint.runId, runId);
        assert.equal(checkpoint.sequence, 1);
        return { summary: "Checkpoint saved.", evidenceRefs: ["receipt:one"] };
      },
      invokeTool: async () => { throw new Error("No tool invocation expected."); }
    });
    assert.equal(result.state, "verifying");
    const checkpoint = getLatestAgentRunCheckpoint(db, runId);
    assert.equal(checkpoint?.sequence, 1);
    assert.deepEqual(checkpoint?.payload.completedSteps, ["inventory", "read"]);
    assert.match(checkpoint?.payloadDigest ?? "", /^[a-f0-9]{64}$/);
    assert.throws(
      () => db.prepare("UPDATE agent_run_checkpoints SET payload_json = '{}' WHERE run_id = ?").run(runId),
      /append-only/
    );
    assert.throws(
      () => db.prepare("DELETE FROM agent_run_checkpoints WHERE run_id = ?").run(runId),
      /append-only/
    );
  } finally {
    db.close();
  }
});

test("agent worker hands successful execution evidence to independent verification", async () => {
  const { db, runId } = setup();
  try {
    const result = await runNextQueuedAgentRun(db, {
      workerId: "worker:executor-success",
      leaseSeconds: 120,
      heartbeatIntervalMs: 1000,
      async invokeTool() { throw new Error("No tool should be invoked in this test."); },
      async execute(context) {
        assert.equal(context.run.id, runId);
        assert.equal(context.assignment.agentId, "agent:research");
        assert.equal(context.operation.status, "running");
        assert.equal(context.signal.aborted, false);
        return { summary: "Evidence is ready for independent review.", evidenceRefs: [] };
      }
    });
    assert.deepEqual(result, { state: "verifying", runId, evidenceCount: 0 });
    assert.equal(getAgentRun(db, runId)?.status, "verifying");
    const operationId = (db.prepare("SELECT operation_id FROM agent_assignments WHERE id = (SELECT assignment_id FROM agent_runs WHERE id = ?)").get(runId) as { operation_id: string }).operation_id;
    assert.equal(getOperation(db, operationId)?.status, "verifying");
    const lease = db.prepare("SELECT released_at FROM agent_run_leases WHERE run_id = ?").get(runId) as { released_at: string | null };
    assert.ok(lease.released_at);
  } finally {
    db.close();
  }
});

test("executor failure interrupts the run and blocks the operation for founder reconciliation", async () => {
  const { db, runId } = setup();
  try {
    const result = await runNextQueuedAgentRun(db, {
      workerId: "worker:executor-failure",
      leaseSeconds: 120,
      heartbeatIntervalMs: 1000,
      async invokeTool() { throw new Error("not expected"); },
      async execute() { throw new Error("model execution failed"); }
    });
    assert.deepEqual(result, { state: "interrupted", runId, code: "AGENT_EXECUTOR_FAILED" });
    assert.equal(getAgentRun(db, runId)?.status, "interrupted");
    const operationId = (db.prepare("SELECT operation_id FROM agent_assignments WHERE id = (SELECT assignment_id FROM agent_runs WHERE id = ?)").get(runId) as { operation_id: string }).operation_id;
    assert.equal(getOperation(db, operationId)?.status, "blocked");
    const lease = db.prepare("SELECT released_at FROM agent_run_leases WHERE run_id = ?").get(runId) as { released_at: string | null };
    assert.ok(lease.released_at);
  } finally {
    db.close();
  }
});

test("uncertain tool receipts block verification and retain the run budget reservation", () => {
  const { db, scope, runId } = setup();
  try {
    const lease = claimAgentRun(db, { runId, scope, workerId: "worker:uncertain-tool", leaseSeconds: 120 }, now);
    const assignmentRow = db.prepare("SELECT operation_id FROM agent_assignments WHERE id = (SELECT assignment_id FROM agent_runs WHERE id = ?)")
      .get(runId) as { operation_id: string };
    const reservationGroupId = lease.reservationGroupId;
    assert.ok(reservationGroupId);
    const payload = {
      organizationId: scope.organizationId,
      ventureId: scope.ventureId,
      ...(scope.projectId ? { projectId: scope.projectId } : {}),
      rootId: "root",
      rootVersion: 1,
      relativePaths: ["src/index.ts"]
    };
    const authorization = evaluateAndRecordToolAuthorization(db, {
      idempotencyKey: randomUUID(),
      request: {
        operationId: assignmentRow.operation_id,
        scope,
        agentRunId: runId,
        actorType: "agent",
        actorId: "agent:research",
        actionClass: "B",
        actionType: "repository.read",
        toolRef: "repository.read",
        risk: "low",
        environment: "local",
        estimatedCost: { amount: 1, currency: "USD" },
        policyVersion: "1.0.0",
        requestedAt: now
      },
      payload,
      adapterVersion: "1.0.0",
      budgetReservationGroupId: reservationGroupId,
      now
    });
    assert.equal(authorization.decision.outcome, "allow");
    const receipt = beginToolInvocation(db, {
      authorizationId: authorization.authorizationId,
      payload,
      adapterRef: "repository.read",
      adapterVersion: "1.0.0",
      idempotencyKey: randomUUID(),
      workerId: lease.workerId,
      leaseToken: lease.leaseToken,
      now
    });
    assert.equal(receipt.state, "started");
    assert.throws(() => submitAgentRunForVerification(db, {
      runId, workerId: lease.workerId, leaseToken: lease.leaseToken,
      summary: "Unresolved invocation.", evidenceRefs: []
    }, now), (error: unknown) => error instanceof AgentRunWorkerError && error.code === "UNCERTAIN_TOOL_RECEIPT");
    interruptAgentRunLease(db, {
      runId, workerId: lease.workerId, leaseToken: lease.leaseToken,
      reason: "Worker stopped after a tool call began."
    }, now);
    const latestBudgetEvent = db.prepare(`
      SELECT e.status FROM budget_reservation_events e
      JOIN budget_reservations r ON r.id = e.reservation_id
      WHERE r.group_id = ? ORDER BY e.sequence DESC LIMIT 1
    `).get(reservationGroupId) as { status: string };
    assert.equal(latestBudgetEvent.status, "reserved");
    const event = listAgentRunEvents(db, runId).find(item => item.eventType === "agent.run.interrupted");
    assert.equal((event?.payload as { reservationHeldForReconciliation?: boolean }).reservationHeldForReconciliation, true);
  } finally {
    db.close();
  }
});

test("only the current lease owner can interrupt a run", () => {
  const { db, scope, runId } = setup();
  try {
    const lease = claimAgentRun(db, { runId, scope, workerId: "worker:owner", leaseSeconds: 120 }, now);
    assert.throws(() => interruptAgentRunLease(db, {
      runId, workerId: "worker:other", leaseToken: lease.leaseToken, reason: "wrong owner"
    }, now), /current worker holding an unexpired run lease/);
    assert.equal(getAgentRun(db, runId)?.status, "running");
  } finally {
    db.close();
  }
});

test("the active lease guard permits inventory only when the approved assignment allows it", () => {
  const { db, scope, runId, assignmentId } = setup();
  try {
    const lease = claimAgentRun(db, {
      runId, scope, workerId: "worker:inventory-guard", leaseSeconds: 120
    }, now);
    const operationId = (db.prepare("SELECT operation_id FROM agent_assignments WHERE id = ?")
      .get(assignmentId) as { operation_id: string }).operation_id;
    const active = assertAgentRunActiveForRepositoryRead(db, {
      runId,
      actorId: "agent:research",
      operationId,
      toolRef: "repository.inventory",
      scope,
      now
    });
    assert.equal(active.workerId, lease.workerId);
    assert.throws(() => assertAgentRunActiveForRepositoryRead(db, {
      runId,
      actorId: "agent:research",
      operationId,
      toolRef: "filesystem.enumerate",
      scope,
      now
    }), /outside the founder-approved assignment/);
  } finally {
    db.close();
  }
});

test("verification handoff releases the worker lease and reservation without marking success", () => {
  const { db, scope, runId, assignmentId } = setup();
  try {
    const lease = claimAgentRun(db, {
      runId, scope, workerId: "worker:verification-handoff", leaseSeconds: 120
    }, now);
    assert.throws(() => submitAgentRunForVerification(db, {
      runId,
      workerId: lease.workerId,
      leaseToken: "wrong-token",
      summary: "Completed repository inspection.",
      evidenceRefs: []
    }, now), (error: unknown) =>
      error instanceof AgentRunWorkerError && error.code === "LEASE_NOT_OWNED");

    const result = submitAgentRunForVerification(db, {
      runId,
      workerId: lease.workerId,
      leaseToken: lease.leaseToken,
      summary: "Inspected the approved repository paths and prepared evidence.",
      evidenceRefs: []
    }, "2026-12-13T20:00:30.000Z");

    assert.equal(result.status, "verifying");
    assert.equal(result.evidenceCount, 0);
    assert.equal(getAgentRun(db, runId)?.status, "verifying");
    assert.equal(getAgentRun(db, runId)?.finishedAt, undefined);
    const operationId = (db.prepare("SELECT operation_id FROM agent_assignments WHERE id = ?")
      .get(assignmentId) as { operation_id: string }).operation_id;
    assert.equal(getOperation(db, operationId)?.status, "verifying");
    const released = db.prepare("SELECT released_at FROM agent_run_leases WHERE run_id = ?")
      .get(runId) as { released_at: string | null };
    assert.ok(released.released_at);
    const event = listAgentRunEvents(db, runId).find(item => item.eventType === "agent.run.verifying");
    assert.ok(event);
    assert.equal((event?.payload as { verificationRequired?: boolean }).verificationRequired, true);
  } finally {
    db.close();
  }
});

test("verification handoff rejects evidence references without a successful run receipt", () => {
  const { db, scope, runId } = setup();
  try {
    const lease = claimAgentRun(db, {
      runId, scope, workerId: "worker:unverified-evidence", leaseSeconds: 120
    }, now);
    assert.throws(() => submitAgentRunForVerification(db, {
      runId,
      workerId: lease.workerId,
      leaseToken: lease.leaseToken,
      summary: "A claimed report without a tool receipt.",
      evidenceRefs: ["artifact:unverified-report"]
    }, "2026-12-13T20:00:10.000Z"), (error: unknown) =>
      error instanceof AgentRunWorkerError && error.code === "EVIDENCE_REFERENCE_INVALID");
    assert.equal(getAgentRun(db, runId)?.status, "running");
  } finally {
    db.close();
  }
});

test("only an independent founder can complete a run after every mandatory criterion passes", () => {
  const { db, scope, runId, assignmentId } = setup();
  try {
    const lease = claimAgentRun(db, {
      runId, scope, workerId: "worker:verified-run", leaseSeconds: 120
    }, now);
    submitAgentRunForVerification(db, {
      runId,
      workerId: lease.workerId,
      leaseToken: lease.leaseToken,
      summary: "Prepared the evidence package.",
      evidenceRefs: []
    }, "2026-12-13T20:00:20.000Z");

    const verification = {
      runId,
      verifierType: "founder" as const,
      verifierId: founder.id,
      decision: "approve" as const,
      summary: "Reviewed the evidence and confirmed the required deliverable.",
      reportRef: "artifact:verification-report",
      criteriaResults: [{
        criterionId: "deliverable",
        passed: true,
        evidenceRefs: []
      }]
    };
    assert.throws(() => recordAgentRunVerification(db, {
      ...verification,
      verifierType: "human",
      verifierId: "agent:research"
    }, "2026-12-13T20:00:30.000Z"), (error: unknown) =>
      error instanceof AgentRunWorkerError && error.code === "INDEPENDENT_VERIFIER_REQUIRED");
    assert.throws(() => recordAgentRunVerification(db, {
      ...verification,
      criteriaResults: [{ criterionId: "deliverable", passed: false, evidenceRefs: [] }]
    }, "2026-12-13T20:00:30.000Z"), (error: unknown) =>
      error instanceof AgentRunWorkerError && error.code === "MANDATORY_CRITERIA_FAILED");
    assert.equal(getAgentRun(db, runId)?.status, "verifying");
    assert.throws(() => recordAgentRunVerification(db, {
      ...verification,
      criteriaResults: [{
        criterionId: "deliverable",
        passed: true,
        evidenceRefs: ["sidon:tool-receipt:00000000-0000-4000-8000-000000000099"]
      }]
    }, "2026-12-13T20:00:30.000Z"), (error: unknown) =>
      error instanceof AgentRunWorkerError && error.code === "VERIFICATION_EVIDENCE_NOT_SUBMITTED");

    const result = recordAgentRunVerification(db, verification, "2026-12-13T20:00:30.000Z");
    assert.equal(result.status, "completed");
    assert.equal(getAgentRun(db, runId)?.status, "completed");
    assert.ok(getAgentRun(db, runId)?.finishedAt);
    const operationId = (db.prepare("SELECT operation_id FROM agent_assignments WHERE id = ?")
      .get(assignmentId) as { operation_id: string }).operation_id;
    assert.equal(getOperation(db, operationId)?.status, "completed");
    const event = listAgentRunEvents(db, runId).find(item => item.eventType === "agent.run.verification_passed");
    assert.equal(event?.actorId, founder.id);
  } finally {
    db.close();
  }
});

test("zero-cost runs still require budget coverage and create an auditable zero-value reservation", () => {
  const uncovered = setup({ budget: false, maxCost: 0 });
  try {
    assert.throws(
      () => claimAgentRun(uncovered.db, {
        runId: uncovered.runId, scope: uncovered.scope, workerId: "worker:free-uncovered", leaseSeconds: 60
      }, now),
      /No active budget covers this scope/
    );
    assert.equal(getAgentRun(uncovered.db, uncovered.runId)?.status, "queued");
    assert.equal((uncovered.db.prepare("SELECT COUNT(*) AS count FROM budget_reservations").get() as { count: number }).count, 0);
  } finally {
    uncovered.db.close();
  }

  const covered = setup({ maxCost: 0 });
  try {
    const lease = claimAgentRun(covered.db, {
      runId: covered.runId, scope: covered.scope, workerId: "worker:free-covered", leaseSeconds: 60
    }, now);
    assert.ok(lease.reservationGroupId);
    const rows = covered.db.prepare("SELECT amount FROM budget_reservations WHERE group_id = ?")
      .all(lease.reservationGroupId) as Array<{ amount: number }>;
    assert.deepEqual(rows, [{ amount: 0 }]);
    const events = covered.db.prepare(`
      SELECT e.status FROM budget_reservation_events e
      JOIN budget_reservations r ON r.id = e.reservation_id
      WHERE r.group_id = ? ORDER BY e.sequence
    `).all(lease.reservationGroupId) as Array<{ status: string }>;
    assert.deepEqual(events, [{ status: "reserved" }]);
  } finally {
    covered.db.close();
  }
});

test("claims a queued run once, stores only a token digest and reserves its approved cost ceiling", () => {
  const { db, scope, runId } = setup();
  try {
    const lease = claimAgentRun(db, {
      runId, scope, workerId: "worker:test-a", leaseSeconds: 60
    }, now);
    assert.equal(lease.run.status, "running");
    assert.equal(getOperation(db, (db.prepare("SELECT operation_id FROM agent_assignments WHERE id = ?").get(lease.run.assignmentId) as { operation_id: string }).operation_id)?.status, "running");
    assert.equal(lease.workerId, "worker:test-a");
    assert.equal(lease.expiresAt, "2026-12-13T20:01:00.000Z");
    assert.equal(lease.reservationGroupId !== undefined, true);
    const stored = db.prepare("SELECT token_hash FROM agent_run_leases WHERE run_id = ?").get(runId) as { token_hash: string };
    assert.notEqual(stored.token_hash, lease.leaseToken);
    assert.equal((db.prepare("SELECT COUNT(*) AS count FROM budget_reservations WHERE group_id = ?").get(lease.reservationGroupId) as { count: number }).count, 1);
    assert.throws(
      () => claimAgentRun(db, { runId, scope, workerId: "worker:test-b", leaseSeconds: 60 }, now),
      (error: unknown) => error instanceof AgentRunWorkerError && error.code === "RUN_NOT_QUEUED"
    );
    assert.equal(listAgentRunEvents(db, runId).some(event => event.eventType === "agent.run.claimed"), true);
  } finally {
    db.close();
  }
});

test("prevents concurrent runs for the same assignment", () => {
  const { db, scope, assignmentId, runId } = setup();
  try {
    const second = createAgentRun(db, {
      scope, assignmentId, idempotencyKey: randomUUID()
    }, founder, now);
    const firstLease = claimAgentRun(db, {
      runId, scope, workerId: "worker:serial-a", leaseSeconds: 60
    }, now);
    assert.equal(firstLease.run.status, "running");
    assert.throws(
      () => claimAgentRun(db, {
        runId: second.run.id, scope, workerId: "worker:serial-b", leaseSeconds: 60
      }, now),
      (error: unknown) => error instanceof AgentRunWorkerError && error.code === "ASSIGNMENT_ALREADY_RUNNING"
    );
    assert.equal((db.prepare("SELECT COUNT(*) AS count FROM budget_reservations").get() as { count: number }).count, 1);
  } finally {
    db.close();
  }
});

test("claim does not substitute assignment approval for action-specific environment or approval checks", () => {
  const { db, scope, runId } = setup({ approvalRequired: true, grantEnvironment: "production" });
  try {
    const lease = claimAgentRun(db, {
      runId, scope, workerId: "worker:action-policy-boundary", leaseSeconds: 60
    }, now);
    assert.equal(lease.run.status, "running");
    assert.equal(lease.reservationGroupId !== undefined, true);
    // Claim only acquires a lease. The future per-action broker must enforce
    // the grant's production environment and separate-approval requirement.
  } finally {
    db.close();
  }
});

test("renews only the current lease and rejects stale tokens and workers", () => {
  const { db, scope, runId } = setup();
  try {
    const lease = claimAgentRun(db, { runId, scope, workerId: "worker:test-a", leaseSeconds: 60 }, now);
    const heartbeat = heartbeatAgentRunLease(db, {
      runId, workerId: lease.workerId, leaseToken: lease.leaseToken, leaseSeconds: 60
    }, "2026-12-13T20:00:30.000Z");
    assert.equal(heartbeat.expiresAt, "2026-12-13T20:01:30.000Z");
    assert.throws(
      () => heartbeatAgentRunLease(db, {
        runId, workerId: lease.workerId, leaseToken: "stale-token", leaseSeconds: 60
      }, "2026-12-13T20:00:40.000Z"),
      (error: unknown) => error instanceof AgentRunWorkerError && error.code === "LEASE_NOT_OWNED"
    );
  } finally {
    db.close();
  }
});

test("heartbeat revalidates permission revocation and emergency stop after claim", () => {
  const revoked = setup();
  try {
    const lease = claimAgentRun(revoked.db, {
      runId: revoked.runId, scope: revoked.scope, workerId: "worker:revocation-check", leaseSeconds: 60
    }, now);
    revoked.db.prepare(`
      INSERT INTO permission_grant_events(id, grant_id, grant_version, event_type, actor_id, reason, occurred_at)
      VALUES (?, 'grant:repository.read', 1, 'revoked', ?, 'Revoke while worker is leased', ?)
    `).run(randomUUID(), founder.id, "2026-12-13T20:00:10.000Z");
    assert.throws(
      () => heartbeatAgentRunLease(revoked.db, {
        runId: revoked.runId, workerId: lease.workerId, leaseToken: lease.leaseToken, leaseSeconds: 60
      }, "2026-12-13T20:00:20.000Z"),
      (error: unknown) => error instanceof AgentRunWorkerError && error.code === "PERMISSION_GRANT_INACTIVE"
    );
  } finally {
    revoked.db.close();
  }

  const stopped = setup();
  try {
    const lease = claimAgentRun(stopped.db, {
      runId: stopped.runId, scope: stopped.scope, workerId: "worker:stop-check", leaseSeconds: 60
    }, now);
    setEmergencyControl(stopped.db, {
      organizationId: stopped.scope.organizationId,
      ventureId: stopped.scope.ventureId,
      state: "stopped",
      actorId: founder.id,
      reason: "Emergency stop after claim",
      occurredAt: "2026-12-13T20:00:10.000Z"
    }, founder);
    assert.throws(
      () => heartbeatAgentRunLease(stopped.db, {
        runId: stopped.runId, workerId: lease.workerId, leaseToken: lease.leaseToken, leaseSeconds: 60
      }, "2026-12-13T20:00:20.000Z"),
      (error: unknown) => error instanceof AgentRunWorkerError && error.code === "EMERGENCY_STOP"
    );
  } finally {
    stopped.db.close();
  }
});

test("an expired lease is interrupted, its unused budget is released and its token can no longer heartbeat", () => {
  const { db, scope, runId } = setup();
  try {
    const lease = claimAgentRun(db, { runId, scope, workerId: "worker:crashed", leaseSeconds: 10 }, now);
    const recovered = recoverExpiredAgentRunLease(db, runId, "2026-12-13T20:00:11.000Z");
    assert.equal(recovered.recovered, true);
    assert.equal(recovered.run?.status, "interrupted");
    assert.equal(recovered.run?.finishedAt, "2026-12-13T20:00:11.000Z");
    const operationId = (db.prepare("SELECT operation_id FROM agent_assignments WHERE id = ?").get(recovered.run?.assignmentId) as { operation_id: string }).operation_id;
    assert.equal(getOperation(db, operationId)?.status, "blocked");
    const reservationEvents = db.prepare(`
      SELECT e.status FROM budget_reservation_events e
      JOIN budget_reservations r ON r.id = e.reservation_id
      WHERE r.group_id = ? ORDER BY e.sequence
    `).all(lease.reservationGroupId) as Array<{ status: string }>;
    assert.deepEqual(reservationEvents.map(event => event.status), ["reserved", "released"]);
    assert.equal(recoverExpiredAgentRunLease(db, runId, "2026-12-13T20:00:12.000Z").recovered, false);
    assert.throws(
      () => heartbeatAgentRunLease(db, {
        runId, workerId: lease.workerId, leaseToken: lease.leaseToken, leaseSeconds: 60
      }, "2026-12-13T20:00:12.000Z"),
      (error: unknown) => error instanceof AgentRunWorkerError && error.code === "LEASE_NOT_OWNED"
    );
    assert.equal(getAgentRun(db, runId)?.status, "interrupted");
  } finally {
    db.close();
  }
});

test("claim fails closed when the permission grant is absent or revoked", () => {
  const missing = setup({ grant: false });
  try {
    assert.throws(
      () => claimAgentRun(missing.db, {
        runId: missing.runId, scope: missing.scope, workerId: "worker:no-grant", leaseSeconds: 60
      }, now),
      (error: unknown) => error instanceof AgentRunWorkerError && error.code === "PERMISSION_GRANT_INACTIVE"
    );
  } finally {
    missing.db.close();
  }

  const revoked = setup();
  try {
    revoked.db.prepare(`
      INSERT INTO permission_grant_events(id, grant_id, grant_version, event_type, actor_id, reason, occurred_at)
      VALUES (?, 'grant:repository.read', 1, 'revoked', ?, 'Test revocation', ?)
    `).run(randomUUID(), founder.id, now);
    assert.throws(
      () => claimAgentRun(revoked.db, {
        runId: revoked.runId, scope: revoked.scope, workerId: "worker:revoked", leaseSeconds: 60
      }, "2026-12-13T20:00:01.000Z"),
      (error: unknown) => error instanceof AgentRunWorkerError && error.code === "PERMISSION_GRANT_INACTIVE"
    );
  } finally {
    revoked.db.close();
  }
});

test("claim fails closed without an active budget or during emergency stop", () => {
  const noBudget = setup({ budget: false });
  try {
    assert.throws(
      () => claimAgentRun(noBudget.db, {
        runId: noBudget.runId, scope: noBudget.scope, workerId: "worker:no-budget", leaseSeconds: 60
      }, now),
      /No active budget covers this scope/
    );
  } finally {
    noBudget.db.close();
  }

  const stopped = setup();
  try {
    setEmergencyControl(stopped.db, {
      organizationId: stopped.scope.organizationId,
      ventureId: stopped.scope.ventureId,
      state: "stopped",
      actorId: founder.id,
      reason: "Test emergency stop",
      occurredAt: now
    }, founder);
    assert.throws(
      () => claimAgentRun(stopped.db, {
        runId: stopped.runId, scope: stopped.scope, workerId: "worker:stopped", leaseSeconds: 60
      }, "2026-12-13T20:00:01.000Z"),
      (error: unknown) => error instanceof AgentRunWorkerError && error.code === "EMERGENCY_STOP"
    );
  } finally {
    stopped.db.close();
  }
});

test("lease history is append-only", () => {
  const { db, scope, runId } = setup();
  try {
    claimAgentRun(db, { runId, scope, workerId: "worker:history", leaseSeconds: 60 }, now);
    const event = db.prepare("SELECT id FROM agent_run_lease_events WHERE run_id = ?").get(runId) as { id: string };
    assert.throws(() => db.prepare("UPDATE agent_run_lease_events SET event_type = 'forged' WHERE id = ?").run(event.id), /append-only/);
    assert.throws(() => db.prepare("DELETE FROM agent_run_lease_events WHERE id = ?").run(event.id), /append-only/);
  } finally {
    db.close();
  }
});


test("project-scoped claims require explicit project membership and heartbeat rechecks it", () => {
  const allowed = setup({
    projectId: "project:allowed",
    profileProjectIds: ["project:allowed"]
  });
  try {
    const lease = claimAgentRun(allowed.db, {
      runId: allowed.runId,
      scope: allowed.scope,
      workerId: "worker:project-allowed",
      leaseSeconds: 60
    }, now);
    const heartbeat = heartbeatAgentRunLease(allowed.db, {
      runId: allowed.runId,
      workerId: lease.workerId,
      leaseToken: lease.leaseToken,
      leaseSeconds: 60
    }, "2026-12-13T20:00:20.000Z");
    assert.equal(heartbeat.expiresAt, "2026-12-13T20:01:20.000Z");
  } finally {
    allowed.db.close();
  }

  for (const options of [
    { projectId: "project:outside", profileProjectIds: ["project:allowed"] },
    { projectId: "project:unlisted", profileProjectIds: [] }
  ]) {
    const denied = setup(options);
    try {
      assert.throws(
        () => claimAgentRun(denied.db, {
          runId: denied.runId,
          scope: denied.scope,
          workerId: "worker:project-denied",
          leaseSeconds: 60
        }, now),
        (error: unknown) => error instanceof AgentRunWorkerError && error.code === "AGENT_PROJECT_SCOPE_MISMATCH"
      );
      assert.equal(getAgentRun(denied.db, denied.runId)?.status, "queued");
    } finally {
      denied.db.close();
    }
  }
});


test("worker claims only ready operations and transitions them to running", () => {
  const { db, scope, runId, assignmentId } = setup({ operationStatus: "classified" });
  try {
    const operationId = (db.prepare("SELECT operation_id FROM agent_assignments WHERE id = ?").get(assignmentId) as { operation_id: string }).operation_id;
    assert.throws(
      () => claimAgentRun(db, { runId, scope, workerId: "worker:not-ready", leaseSeconds: 60 }, now),
      (error: unknown) => error instanceof AgentRunWorkerError && error.code === "OPERATION_NOT_EXECUTABLE"
    );
    assert.equal(getOperation(db, operationId)?.status, "classified");
    assert.equal(getAgentRun(db, runId)?.status, "queued");
    assert.equal((db.prepare("SELECT COUNT(*) AS count FROM budget_reservations").get() as { count: number }).count, 0);
  } finally {
    db.close();
  }
});


test("agent tool dispatch is bound to its live run lease, approved assignment and reserved budget", async () => {
  const { db, scope, runId } = setup();
  try {
    const lease = claimAgentRun(db, {
      runId, scope, workerId: "worker:broker-integration", leaseSeconds: 120
    }, now);
    const payload = { repository: "workspace/project", paths: ["src", "docs"], depth: 2 };
    const request = {
      operationId: getOperation(db, (db.prepare("SELECT operation_id FROM agent_assignments WHERE id = ?")
        .get(lease.run.assignmentId) as { operation_id: string }).operation_id)!.id,
      scope,
      agentRunId: runId,
      actorType: "agent" as const,
      actorId: "agent:research",
      actionClass: "B" as const,
      actionType: "repository.read",
      toolRef: "repository.read",
      risk: "low" as const,
      environment: "local" as const,
      estimatedCost: { amount: 1, currency: "USD" },
      policyVersion: "1.0.0",
      requestedAt: now
    };
    const authorization = evaluateAndRecordToolAuthorization(db, {
      idempotencyKey: randomUUID(),
      request,
      payload,
      adapterVersion: "1.0.0",
      budgetReservationGroupId: lease.reservationGroupId,
      now
    });
    assert.equal(authorization.decision.outcome, "allow");

    const registry = new ToolAdapterRegistry();
    let adapterCalls = 0;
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
        adapterCalls += 1;
        assert.equal(context.authorizationId, authorization.authorizationId);
        assert.ok(context.idempotencyKey);
        assert.equal(input.repository, "workspace/project");
        return {
          outcome: "succeeded" as const,
          receipt: { filesInspected: 12, reportArtifact: "artifact:research-brief" }
        };
      }
    });
    const invocationKey = randomUUID();
    const dispatched = await dispatchAuthorizedToolInvocation(db, registry, {
      authorizationId: authorization.authorizationId,
      payload,
      idempotencyKey: invocationKey,
      workerId: lease.workerId,
      leaseToken: lease.leaseToken,
      now
    });
    assert.equal(dispatched.state, "succeeded");
    assert.equal(adapterCalls, 1);
    const replay = await dispatchAuthorizedToolInvocation(db, registry, {
      authorizationId: authorization.authorizationId,
      payload,
      idempotencyKey: invocationKey,
      workerId: lease.workerId,
      leaseToken: "stale-token",
      now
    });
    assert.equal(replay.state, "replayed");
    assert.equal(adapterCalls, 1);
    assert.equal((db.prepare("SELECT state FROM tool_invocation_receipts WHERE authorization_id = ?")
      .get(authorization.authorizationId) as { state: string }).state, "succeeded");
    if (dispatched.state !== "succeeded" || !dispatched.receipt?.id) {
      throw new Error("Expected a successful tool receipt.");
    }
    const receiptId = dispatched.receipt.id;
    const evidence = db.prepare("SELECT * FROM agent_run_evidence WHERE receipt_id = ?")
      .get(receiptId) as { run_id: string; assignment_id: string; tool_ref: string; payload_digest: string; output_digest: string } | undefined;
    assert.ok(evidence);
    assert.equal(evidence.run_id, runId);
    assert.equal(evidence.assignment_id, lease.run.assignmentId);
    assert.equal(evidence.tool_ref, "repository.read");
    assert.match(evidence.payload_digest, /^[a-f0-9]{64}$/);
    assert.match(evidence.output_digest, /^[a-f0-9]{64}$/);
    assert.throws(
      () => db.prepare("UPDATE agent_run_evidence SET evidence_json = '{}' WHERE receipt_id = ?").run(receiptId),
      /agent run evidence is immutable/
    );

    const handoff = submitAgentRunForVerification(db, {
      runId,
      workerId: lease.workerId,
      leaseToken: lease.leaseToken,
      summary: "Repository inspection evidence is ready for review.",
      evidenceRefs: [`sidon:tool-receipt:${receiptId}`]
    }, "2026-12-13T20:00:30.000Z");
    assert.equal(handoff.evidenceCount, 1);
    const handoffEvent = db.prepare(`
      SELECT payload_json FROM agent_run_events
      WHERE run_id = ? AND event_type = 'agent.run.verifying'
      ORDER BY sequence DESC LIMIT 1
    `).get(runId) as { payload_json: string };
    const handoffPayload = JSON.parse(handoffEvent.payload_json);
    assert.equal(handoffPayload.evidenceDetails.length, 1);
    assert.equal(handoffPayload.evidenceDetails[0].reference, `sidon:tool-receipt:${receiptId}`);
    assert.equal(handoffPayload.evidenceDetails[0].toolRef, "repository.read");
    assert.equal(handoffPayload.evidenceDetails[0].adapterVersion, "1.0.0");
    assert.deepEqual(handoffPayload.evidenceDetails[0].receipt, {
      filesInspected: 12,
      reportArtifact: "artifact:research-brief"
    });
  } finally {
    db.close();
  }
});

test("agent invocation cannot start without the live worker lease token", () => {
  const { db, scope, runId } = setup();
  try {
    const lease = claimAgentRun(db, {
      runId, scope, workerId: "worker:broker-token", leaseSeconds: 120
    }, now);
    const payload = { repository: "workspace/project", paths: ["src"] };
    const operationId = (db.prepare("SELECT operation_id FROM agent_assignments WHERE id = ?")
      .get(lease.run.assignmentId) as { operation_id: string }).operation_id;
    const authorization = evaluateAndRecordToolAuthorization(db, {
      idempotencyKey: randomUUID(),
      request: {
        operationId,
        scope,
        agentRunId: runId,
        actorType: "agent",
        actorId: "agent:research",
        actionClass: "B",
        actionType: "repository.read",
        toolRef: "repository.read",
        risk: "low",
        environment: "local",
        estimatedCost: { amount: 1, currency: "USD" },
        policyVersion: "1.0.0",
        requestedAt: now
      },
      payload,
      adapterVersion: "1.0.0",
      budgetReservationGroupId: lease.reservationGroupId,
      now
    });
    assert.equal(authorization.decision.outcome, "allow");
    assert.throws(
      () => beginToolInvocation(db, {
        authorizationId: authorization.authorizationId,
        payload,
        adapterRef: "repository.read",
        adapterVersion: "1.0.0",
        idempotencyKey: randomUUID(),
        workerId: lease.workerId,
        leaseToken: "wrong-token",
        now
      }),
      /current, unexpired lease/
    );
    assert.equal((db.prepare("SELECT COUNT(*) AS count FROM tool_invocation_receipts").get() as { count: number }).count, 0);
  } finally {
    db.close();
  }
});

test("project-scoped leases stop when their registered project is archived", () => {
  const scoped = setup({
    projectId: "project:archived-during-run",
    profileProjectIds: ["project:archived-during-run"]
  });
  try {
    const projectId = scoped.scope.projectId;
    assert.ok(projectId);
    scoped.db.prepare("UPDATE projects SET status = 'archived' WHERE id = ?").run(projectId);
    assert.throws(
      () => claimAgentRun(scoped.db, {
        runId: scoped.runId,
        scope: scoped.scope,
        workerId: "worker:archived-project",
        leaseSeconds: 60
      }, now),
      (error: unknown) => error instanceof AgentRunWorkerError && error.code === "PROJECT_SCOPE_UNAVAILABLE"
    );
    assert.equal(getAgentRun(scoped.db, scoped.runId)?.status, "queued");
  } finally {
    scoped.db.close();
  }
});


test("queued agent runs pin the exact model profile version assigned at creation", () => {
  const { db, scope, assignmentId } = setup();
  try {
    const profileV1 = createModelProfile(db, {
      id: "agent-local-model",
      name: "Agent Local Model",
      modelId: "ollama/qwen2.5-coder:7b",
      taskTypes: ["agentic_coding"],
      timeoutMs: 120000
    }, founder.id, now);
    assignAgentModelProfile(db, {
      taskType: "agentic_coding",
      modelProfileId: profileV1.id,
      modelProfileVersion: profileV1.version,
      scope: { organizationId: scope.organizationId, ventureId: scope.ventureId, agentId: "agent:research" }
    }, founder.id, now);

    const runIdempotencyKey = randomUUID();
    const queued = createAgentRun(db, {
      scope,
      assignmentId,
      taskType: "agentic_coding",
      idempotencyKey: runIdempotencyKey
    }, founder, now);
    assert.equal(queued.run.taskType, "agentic_coding");
    assert.equal(queued.run.modelProfileId, profileV1.id);
    assert.equal(queued.run.modelProfileVersion, 1);

    const profileV2 = createModelProfile(db, {
      id: "agent-local-model",
      name: "Agent Local Model v2",
      modelId: "ollama/llama3.2:3b",
      taskTypes: ["agentic_coding"],
      timeoutMs: 120000
    }, founder.id, "2026-12-13T20:01:00.000Z");
    assignAgentModelProfile(db, {
      taskType: "agentic_coding",
      modelProfileId: profileV2.id,
      modelProfileVersion: profileV2.version,
      scope: { organizationId: scope.organizationId, ventureId: scope.ventureId, agentId: "agent:research" }
    }, founder.id, "2026-12-13T20:01:00.000Z");

    const pinned = getAgentRun(db, queued.run.id);
    assert.equal(pinned?.modelProfileVersion, 1);
    assert.equal(pinned?.modelProfileId, profileV1.id);
    const replay = createAgentRun(db, {
      scope,
      assignmentId,
      taskType: "agentic_coding",
      idempotencyKey: runIdempotencyKey
    }, founder, "2026-12-13T20:02:00.000Z");
    assert.equal(replay.replayed, true);
    assert.equal(replay.run.modelProfileVersion, 1);
    const claimed = claimAgentRun(db, {
      runId: queued.run.id,
      scope,
      workerId: "worker:model-routing",
      leaseSeconds: 120
    }, "2026-12-13T20:02:00.000Z");
    assert.equal(claimed.run.modelProfileId, profileV1.id);
    assert.equal(claimed.run.modelProfileVersion, 1);
    const queuedEvent = listAgentRunEvents(db, queued.run.id).find(event => event.eventType === "agent.run.queued");
    assert.equal((queuedEvent?.payload as { modelRouting?: { profileVersion?: number } } | undefined)?.modelRouting?.profileVersion, 1);
    assert.equal(resolveAgentModelProfile(db, {
      scope: { organizationId: scope.organizationId, ventureId: scope.ventureId, agentId: "agent:research" },
      taskType: "agentic_coding"
    })?.version, 2);
  } finally {
    db.close();
  }
});


test("runtime recovery sweep reconciles expired leases in a bounded batch", () => {
  const { db, scope, runId } = setup();
  try {
    claimAgentRun(db, {
      runId,
      scope,
      workerId: "worker:recovery-sweep",
      leaseSeconds: 10
    }, now);

    const recovered = recoverExpiredAgentRunLeases(db, 20, "2026-12-13T20:00:11.000Z");
    assert.equal(recovered.scanned, 1);
    assert.deepEqual(recovered.recoveredRunIds, [runId]);
    assert.deepEqual(recovered.failed, []);
    assert.equal(getAgentRun(db, runId)?.status, "interrupted");

    const replay = recoverExpiredAgentRunLeases(db, 20, "2026-12-13T20:00:12.000Z");
    assert.equal(replay.scanned, 0);
    assert.deepEqual(replay.recoveredRunIds, []);

    assert.throws(
      () => recoverExpiredAgentRunLeases(db, 0, "2026-12-13T20:00:12.000Z"),
      (error: unknown) => error instanceof AgentRunWorkerError && error.code === "INVALID_RECOVERY_BATCH_SIZE"
    );
  } finally {
    db.close();
  }
});


test("founder-authorized resume creates a successor attempt and passes checkpoint metadata", async () => {
  const { db, scope, runId } = setup();
  try {
    const interrupted = await runNextQueuedAgentRun(db, {
      workerId: "worker:resume-source",
      leaseSeconds: 120,
      heartbeatIntervalMs: 1000,
      execute: async context => {
        context.checkpoint({
          version: 1,
          phase: "repository-research",
          completedTurns: 2,
          evidenceRefs: [],
          seenCallDigests: []
        });
        throw new Error("Simulate worker interruption after checkpoint.");
      },
      invokeTool: async () => { throw new Error("No tool call expected."); }
    });
    assert.equal(interrupted.state, "interrupted");
    const resumed = resumeInterruptedAgentRun(db, {
      runId,
      scope,
      founderId: founder.id
    }, "2026-12-13T20:00:02.000Z");
    assert.equal(resumed.resumedFromRunId, runId);
    assert.equal(resumed.run.attempt, 2);
    assert.equal(resumed.run.status, "queued");
    const operationId = (db.prepare("SELECT operation_id FROM agent_assignments WHERE id = ?").get(getAgentRun(db, runId)!.assignmentId) as { operation_id: string }).operation_id;
    assert.equal(getOperation(db, operationId)?.status, "ready");

    let receivedCheckpoint = false;
    const next = await runNextQueuedAgentRun(db, {
      workerId: "worker:resume-successor",
      leaseSeconds: 120,
      heartbeatIntervalMs: 1000,
      execute: async context => {
        receivedCheckpoint = context.resumeCheckpoint?.runId === runId &&
          context.resumeCheckpoint.payload.completedTurns === 2;
        return { summary: "Resumed from bounded checkpoint metadata.", evidenceRefs: [] };
      },
      invokeTool: async () => { throw new Error("No tool call expected."); }
    });
    assert.equal(next.state, "verifying");
    assert.equal(receivedCheckpoint, true);
  } finally {
    db.close();
  }
});

test("founder-authorized resume rejects successful tool receipts missing from the checkpoint", () => {
  const { db, scope, runId } = setup();
  try {
    const lease = claimAgentRun(db, {
      runId, scope, workerId: "worker:resume-uncheckpointed", leaseSeconds: 120
    }, now);
    recordAgentRunCheckpoint(db, {
      runId, workerId: lease.workerId, leaseToken: lease.leaseToken,
      payload: {
        version: 1, phase: "repository-research", completedTurns: 1,
        evidenceRefs: [], seenCallDigests: []
      }
    }, now);
    const operationId = (db.prepare("SELECT operation_id FROM agent_assignments WHERE id = ?")
      .get(lease.run.assignmentId) as { operation_id: string }).operation_id;
    const payload = { organizationId: scope.organizationId, ventureId: scope.ventureId, rootId: "root", rootVersion: 1 };
    const authorization = evaluateAndRecordToolAuthorization(db, {
      idempotencyKey: randomUUID(),
      request: {
        operationId, scope, agentRunId: runId, actorType: "agent", actorId: "agent:research",
        actionClass: "B", actionType: "repository.read", toolRef: "repository.read",
        risk: "low", environment: "local", estimatedCost: { amount: 1, currency: "USD" },
        policyVersion: "1.0.0", requestedAt: now
      },
      payload, adapterVersion: "1.0.0",
      budgetReservationGroupId: lease.reservationGroupId, now
    });
    const receipt = beginToolInvocation(db, {
      authorizationId: authorization.authorizationId, payload,
      adapterRef: "repository.read", adapterVersion: "1.0.0",
      idempotencyKey: randomUUID(), workerId: lease.workerId, leaseToken: lease.leaseToken, now
    });
    db.prepare("UPDATE tool_invocation_receipts SET state = 'succeeded', receipt_json = ?, completed_at = ? WHERE id = ?")
      .run(JSON.stringify({ state: "succeeded" }), now, receipt.receiptId);
    interruptAgentRunLease(db, {
      runId, workerId: lease.workerId, leaseToken: lease.leaseToken,
      reason: "Interrupted after a successful tool receipt but before checkpoint persistence."
    }, now);
    assert.throws(
      () => resumeInterruptedAgentRun(db, { runId, scope, founderId: founder.id }, "2026-12-13T20:00:02.000Z"),
      (error: unknown) => error instanceof AgentRunWorkerError && error.code === "UNCHECKPOINTED_TOOL_RECEIPT"
    );
  } finally {
    db.close();
  }
});

test("founder-authorized resume rejects a different founder", async () => {
  const { db, scope, runId } = setup();
  try {
    await runNextQueuedAgentRun(db, {
      workerId: "worker:resume-guard",
      leaseSeconds: 120,
      heartbeatIntervalMs: 1000,
      execute: async context => {
        context.checkpoint({
          version: 1, phase: "repository-research", completedTurns: 1,
          evidenceRefs: [], seenCallDigests: []
        });
        throw new Error("Interrupt after checkpoint.");
      },
      invokeTool: async () => { throw new Error("No tool call expected."); }
    });
    assert.throws(
      () => resumeInterruptedAgentRun(db, { runId, scope, founderId: "founder:other" }, "2026-12-13T20:00:02.000Z"),
      (error: unknown) => error instanceof AgentRunWorkerError && error.code === "ASSIGNMENT_REAUTHORIZATION_REQUIRED"
    );
    resumeInterruptedAgentRun(db, { runId, scope, founderId: founder.id }, "2026-12-13T20:00:02.000Z");
    const successor = getAgentRun(db, listQueuedAgentRuns(db, 1)[0]!.id);
    assert.equal(successor?.attempt, 2);
  } finally {
    db.close();
  }
});
