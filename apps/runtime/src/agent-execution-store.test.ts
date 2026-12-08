import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import test from "node:test";
import { createOrganization, createVenture, initializeOrganizationStore } from "./organization-store.js";
import { createOperation, initializeOperationStore } from "./operation-store.js";
import { initializeAgentRegistry, registerAgentProfile } from "./agent-registry.js";
import {
  AgentExecutionError,
  createAgentAssignment,
  decideAgentAssignment,
  initializeAgentExecutionStore,
  listAgentAssignmentEvents,
  listAgentAssignments
} from "./agent-execution-store.js";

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
