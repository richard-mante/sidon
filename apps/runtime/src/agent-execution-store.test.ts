import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import test from "node:test";
import { createOrganization, createVenture, initializeOrganizationStore } from "./organization-store.js";
import { createProject, initializeProjectStore } from "./project-store.js";
import { createOperation, initializeOperationStore } from "./operation-store.js";
import { initializeControlStore, setEmergencyControl } from "./control-store.js";
import { initializeAgentRegistry, registerAgentProfile, recordAgentEvaluation, transitionAgentLifecycle } from "./agent-registry.js";
import {
  AgentExecutionError,
  createAgentAssignment,
  decideAgentAssignment,
  initializeAgentExecutionStore,
  listAgentAssignmentEvents,
  listAgentAssignments
} from "./agent-execution-store.js";
import { createAgentRun, initializeAgentRunStore, listAgentRunEvents, listAgentRuns } from "./agent-run-store.js";

const now = "2026-12-08T00:00:00.000Z";
const founder = { type: "founder" as const, id: "founder:local" };
const criteria = [{
  id: "deliverable",
  description: "Produce a reviewed deliverable with evidence",
  mandatory: true,
  verificationMethod: "human" as const,
  evidenceType: "review-report"
}];

function setup() {
  const db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  initializeOrganizationStore(db);
  initializeOperationStore(db);
  initializeAgentRegistry(db);
  initializeAgentExecutionStore(db);
  initializeControlStore(db);
  initializeAgentRunStore(db);
  const organization = createOrganization(db, { name: "SIDON Test", slug: "sidon-test" }, founder, now);
  const venture = createVenture(db, { organizationId: organization.id, name: "Test Venture", slug: "test-venture" }, founder, now);
  const scope = { organizationId: organization.id, ventureId: venture.id };
  const created = createOperation(db, {
    scope,
    objective: "Prepare a reviewed deliverable",
    category: "research",
    priority: "normal",
    requestedBy: founder.id,
    idempotencyKey: randomUUID()
  }, now);
  db.prepare("UPDATE operations SET status = 'classified', procedure_id = 'research.test-sop', procedure_version = '1.0.0', acceptance_criteria_json = ? WHERE id = ?")
    .run(JSON.stringify(criteria), created.operation.id);
  registerAgentProfile(db, {
    agentId: "agent:research",
    profileVersion: 1,
    name: "Research Analyst",
    role: "research-analyst",
    lifecycle: "proposed",
    scope: { organizationId: organization.id, ventureIds: [venture.id], projectIds: [] },
    skills: [],
    knowledgeCollectionRefs: [],
    procedureRefs: [],
    toolRefs: ["repository.read"],
    permissionGrantRefs: ["repository.read"],
    learningObjectives: ["Produce evidence-backed research"],
    budgetPolicyRef: "budget:research",
    createdBy: founder.id,
    createdAt: now,
    updatedAt: now
  });
  transitionAgentLifecycle(db, {
    agentId: "agent:research", profileVersion: 1, target: "evaluating",
    actorId: "sidon:agent-readiness-evaluator", reason: "Prepare active assignment fixture", occurredAt: now
  });
  recordAgentEvaluation(db, {
    id: randomUUID(), agentId: "agent:research", profileVersion: 1,
    suiteRef: "sidon.agent-readiness.v1", passed: true,
    checks: [{ id: "fixture-ready", label: "Fixture readiness", passed: true, blocking: true, detail: "The test fixture is ready." }],
    evaluatedAt: now, evaluatorId: "sidon:agent-readiness-evaluator",
    reportRef: "sidon:agent-evaluation:assignment-fixture", limitations: []
  });
  transitionAgentLifecycle(db, {
    agentId: "agent:research", profileVersion: 1, target: "active",
    actorId: founder.id, reason: "Activate test fixture after passing evaluation", occurredAt: now,
    guards: { evaluationPassed: true, authorized: true }
  });
  return { db, scope, operationId: created.operation.id };
}

function assignmentInput(scope: { organizationId: string; ventureId: string }, operationId: string, idempotencyKey = randomUUID()) {
  return {
    scope,
    operationId,
    agentId: "agent:research",
    profileVersion: 1,
    objective: "Research the market and return a cited findings brief",
    inputRefs: ["knowledge://source/market-brief"],
    dependsOnAssignmentIds: [],
    acceptanceCriteria: criteria,
    allowedToolRefs: ["repository.read"],
    permissionGrantRefs: ["repository.read"],
    budgetPolicyRef: "budget:research",
    limits: { maxAttempts: 2, maxDurationSeconds: 3600, maxCost: { amount: 5, currency: "USD" } },
    idempotencyKey
  };
}

test("creates a scoped proposed assignment and replays an identical idempotent request", () => {
  const { db, scope, operationId } = setup();
  try {
    const input = assignmentInput(scope, operationId);
    const first = createAgentAssignment(db, input, founder.id, now);
    const replay = createAgentAssignment(db, input, founder.id, now);
    assert.equal(first.assignment.status, "proposed");
    assert.equal(first.assignment.version, 1);
    assert.equal(first.assignment.createdBy, founder.id);
    assert.equal(first.replayed, false);
    assert.equal(replay.replayed, true);
    assert.equal(replay.assignment.id, first.assignment.id);
    assert.equal(listAgentAssignments(db, { scope, limit: 10 }).length, 1);
    assert.equal(listAgentAssignmentEvents(db, first.assignment.id)[0]?.eventType, "agent.assignment.proposed");
  } finally {
    db.close();
  }
});

test("rejects reuse of an assignment idempotency key with changed input", () => {
  const { db, scope, operationId } = setup();
  try {
    const key = randomUUID();
    createAgentAssignment(db, assignmentInput(scope, operationId, key), founder.id, now);
    assert.throws(
      () => createAgentAssignment(db, { ...assignmentInput(scope, operationId, key), objective: "Changed objective" }, founder.id, now),
      (error: unknown) => error instanceof AgentExecutionError && error.code === "IDEMPOTENCY_CONFLICT"
    );
  } finally {
    db.close();
  }
});

test("requires assignment scope and acceptance criteria to match the classified operation", () => {
  const { db, scope, operationId } = setup();
  try {
    assert.throws(
      () => createAgentAssignment(db, { ...assignmentInput(scope, operationId), scope: { ...scope, ventureId: "another-venture" } }, founder.id, now),
      (error: unknown) => error instanceof AgentExecutionError && error.code === "ASSIGNMENT_SCOPE_MISMATCH"
    );
    assert.throws(
      () => createAgentAssignment(db, { ...assignmentInput(scope, operationId), acceptanceCriteria: [{ ...criteria[0], description: "Different criterion" }] }, founder.id, now),
      (error: unknown) => error instanceof AgentExecutionError && error.code === "ACCEPTANCE_CRITERIA_MISMATCH"
    );
  } finally {
    db.close();
  }
});

test("does not allow an assignment to request ungranted tools or permissions", () => {
  const { db, scope, operationId } = setup();
  try {
    assert.throws(
      () => createAgentAssignment(db, { ...assignmentInput(scope, operationId), allowedToolRefs: ["shell.exec"] }, founder.id, now),
      (error: unknown) => error instanceof AgentExecutionError && error.code === "TOOL_REFERENCE_NOT_GRANTED"
    );
    assert.throws(
      () => createAgentAssignment(db, { ...assignmentInput(scope, operationId), permissionGrantRefs: ["filesystem.write"] }, founder.id, now),
      (error: unknown) => error instanceof AgentExecutionError && error.code === "PERMISSION_REFERENCE_NOT_GRANTED"
    );
  } finally {
    db.close();
  }
});

test("records founder approval with optimistic versioning and append-only history", () => {
  const { db, scope, operationId } = setup();
  try {
    const { assignment } = createAgentAssignment(db, assignmentInput(scope, operationId), founder.id, now);
    const approved = decideAgentAssignment(db, {
      scope,
      assignmentId: assignment.id,
      expectedVersion: 1,
      decision: "approve",
      reason: "I approve this bounded assignment proposal."
    }, founder.id, now);
    assert.equal(approved.status, "approved");
    assert.equal(approved.version, 2);
    assert.equal(approved.approvedBy, founder.id);
    assert.equal(approved.approvedAt, now);
    assert.deepEqual(listAgentAssignmentEvents(db, assignment.id).map(event => event.eventType), [
      "agent.assignment.proposed",
      "agent.assignment.approved"
    ]);
    assert.throws(
      () => decideAgentAssignment(db, {
        scope,
        assignmentId: assignment.id,
        expectedVersion: 1,
        decision: "reject",
        reason: "Stale decision"
      }, founder.id, now),
      (error: unknown) => error instanceof AgentExecutionError && error.code === "VERSION_CONFLICT"
    );
  } finally {
    db.close();
  }
});

test("does not allow assignment creation before the linked operation is classified", () => {
  const { db, scope, operationId } = setup();
  try {
    db.prepare("UPDATE operations SET status = 'received' WHERE id = ?").run(operationId);
    assert.throws(
      () => createAgentAssignment(db, assignmentInput(scope, operationId), founder.id, now),
      (error: unknown) => error instanceof AgentExecutionError && error.code === "OPERATION_NOT_CLASSIFIED"
    );
  } finally {
    db.close();
  }
});


test("assignment event history cannot be updated or deleted", () => {
  const { db, scope, operationId } = setup();
  try {
    const { assignment } = createAgentAssignment(db, assignmentInput(scope, operationId), founder.id, now);
    const event = db.prepare("SELECT id FROM agent_assignment_events WHERE assignment_id = ?").get(assignment.id) as { id: string };
    assert.throws(() => db.prepare("UPDATE agent_assignment_events SET event_type = 'rewritten' WHERE id = ?").run(event.id), /append-only/);
    assert.throws(() => db.prepare("DELETE FROM agent_assignment_events WHERE id = ?").run(event.id), /append-only/);
  } finally {
    db.close();
  }
});


test("queues an approved assignment as a durable run record and replays idempotently", () => {
  const { db, scope, operationId } = setup();
  try {
    const { assignment } = createAgentAssignment(db, assignmentInput(scope, operationId), founder.id, now);
    const approved = decideAgentAssignment(db, {
      scope, assignmentId: assignment.id, expectedVersion: 1,
      decision: "approve", reason: "Approve the bounded research run."
    }, founder.id, now);
    const input = { scope, assignmentId: assignment.id, idempotencyKey: randomUUID() };
    const first = createAgentRun(db, input, founder, now);
    const replay = createAgentRun(db, input, founder, now);
    assert.equal(first.run.status, "queued");
    assert.equal(first.run.attempt, 1);
    assert.equal(first.run.assignmentId, approved.id);
    assert.equal(first.replayed, false);
    assert.equal(replay.replayed, true);
    assert.equal(replay.run.id, first.run.id);
    assert.equal(listAgentRuns(db, { scope, assignmentId: assignment.id, limit: 10 }).length, 1);
    assert.equal(listAgentRunEvents(db, first.run.id)[0]?.eventType, "agent.run.queued");
    assert.throws(
      () => db.prepare("UPDATE agent_run_events SET event_type='forged' WHERE run_id=?").run(first.run.id)
    );
  } finally {
    db.close();
  }
});

test("does not queue runs for unapproved assignments or a different approving actor", () => {
  const { db, scope, operationId } = setup();
  try {
    const { assignment } = createAgentAssignment(db, assignmentInput(scope, operationId), founder.id, now);
    assert.throws(
      () => createAgentRun(db, { scope, assignmentId: assignment.id, idempotencyKey: randomUUID() }, founder, now),
      (error: unknown) => error instanceof AgentExecutionError && error.code === "ASSIGNMENT_NOT_APPROVED"
    );
    decideAgentAssignment(db, {
      scope, assignmentId: assignment.id, expectedVersion: 1,
      decision: "approve", reason: "Approve the bounded research run."
    }, founder.id, now);
    assert.throws(
      () => createAgentRun(db, { scope, assignmentId: assignment.id, idempotencyKey: randomUUID() }, { type: "founder", id: "founder:other" }, now),
      (error: unknown) => error instanceof AgentExecutionError && error.code === "RUN_CREATION_UNAUTHORIZED"
    );
  } finally {
    db.close();
  }
});

test("emergency stop and assignment attempt limits block new run queue entries", () => {
  const { db, scope, operationId } = setup();
  try {
    const input = assignmentInput(scope, operationId);
    const { assignment } = createAgentAssignment(db, { ...input, limits: { ...input.limits, maxAttempts: 1 } }, founder.id, now);
    decideAgentAssignment(db, {
      scope, assignmentId: assignment.id, expectedVersion: 1,
      decision: "approve", reason: "Approve one bounded attempt."
    }, founder.id, now);
    setEmergencyControl(db, {
      organizationId: scope.organizationId, ventureId: scope.ventureId,
      state: "stopped", actorId: founder.id, reason: "Contain an incident", occurredAt: now
    }, founder);
    assert.throws(
      () => createAgentRun(db, { scope, assignmentId: assignment.id, idempotencyKey: randomUUID() }, founder, now),
      (error: unknown) => error instanceof AgentExecutionError && error.code === "EMERGENCY_STOP"
    );
    setEmergencyControl(db, {
      organizationId: scope.organizationId, ventureId: scope.ventureId,
      state: "resumed", actorId: founder.id, reason: "Incident resolved", occurredAt: "2026-12-08T00:10:00.000Z"
    }, founder);
    createAgentRun(db, { scope, assignmentId: assignment.id, idempotencyKey: randomUUID() }, founder, "2026-12-08T00:11:00.000Z");
    assert.throws(
      () => createAgentRun(db, { scope, assignmentId: assignment.id, idempotencyKey: randomUUID() }, founder, "2026-12-08T00:12:00.000Z"),
      (error: unknown) => error instanceof AgentExecutionError && error.code === "ATTEMPT_LIMIT_REACHED"
    );
  } finally {
    db.close();
  }
});

test("queued run records do not reserve budget or imply execution", () => {
  const { db, scope, operationId } = setup();
  try {
    const { assignment } = createAgentAssignment(db, assignmentInput(scope, operationId), founder.id, now);
    decideAgentAssignment(db, {
      scope, assignmentId: assignment.id, expectedVersion: 1,
      decision: "approve", reason: "Approve the bounded research run."
    }, founder.id, now);
    const queued = createAgentRun(
      db, { scope, assignmentId: assignment.id, idempotencyKey: randomUUID() }, founder, now
    );
    assert.equal(queued.run.status, "queued");
    assert.equal(queued.run.startedAt, undefined);
    assert.equal((db.prepare("SELECT COUNT(*) AS count FROM budget_reservations").get() as { count: number }).count, 0);
    const event = listAgentRunEvents(db, queued.run.id)[0];
    assert.equal((event?.payload as { budgetReservation?: string }).budgetReservation, "pending");
  } finally {
    db.close();
  }
});


test("rejects a project-scoped assignment unless the agent profile explicitly lists that project", () => {
  const { db, scope } = setup();
  try {
    initializeProjectStore(db);
    const project = createProject(db, {
      scope,
      name: "Restricted Project",
      slug: "restricted-project"
    }, founder.id, now);
    const projectScope = { ...scope, projectId: project.id };
    const projectOperation = createOperation(db, {
      scope: projectScope,
      objective: "Prepare a project-specific reviewed deliverable",
      category: "research",
      priority: "normal",
      requestedBy: founder.id,
      idempotencyKey: randomUUID()
    }, now);
    db.prepare("UPDATE operations SET status = 'classified', procedure_id = 'research.test-sop', procedure_version = '1.0.0', acceptance_criteria_json = ? WHERE id = ?")
      .run(JSON.stringify(criteria), projectOperation.operation.id);

    assert.throws(
      () => createAgentAssignment(
        db,
        assignmentInput(projectScope, projectOperation.operation.id),
        founder.id,
        now
      ),
      (error: unknown) => error instanceof AgentExecutionError && error.code === "AGENT_PROJECT_SCOPE_MISMATCH"
    );
  } finally {
    db.close();
  }
});

test("rejects project-scoped assignments when the project does not exist in the requested venture", () => {
  const { db, scope, operationId } = setup();
  try {
    initializeProjectStore(db);
    const projectScope = { ...scope, projectId: randomUUID() };
    assert.throws(
      () => createAgentAssignment(db, assignmentInput(projectScope, operationId), founder.id, now),
      (error: unknown) => error instanceof AgentExecutionError && error.code === "PROJECT_SCOPE_UNAVAILABLE"
    );
  } finally {
    db.close();
  }
});
