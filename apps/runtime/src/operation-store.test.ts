import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import type { OperationStatus } from "@sidon/contracts";
import type { TransitionGuards } from "@sidon/domain";
import test from "node:test";
import { createVenture, initializeOrganizationStore } from "./organization-store.js";
import {
  initializeProcedureRegistry,
  ProcedureRegistryError,
  registerProcedureVersion,
  recordProcedureReview,
  transitionProcedureLifecycle,
  createProcedurePublicationRequest,
  decideProcedurePublication
} from "./procedure-registry.js";
import {
  classifyOperation,
  createOperation,
  getOperation,
  initializeOperationStore,
  listOperationTransitions,
  listOperations,
  OperationTransitionError,
  transitionOperation
} from "./operation-store.js";

const timestamp = "2026-12-05T00:00:00.000Z";
const scope = { organizationId: "founder", ventureId: "sandbox" };

function setup() {
  const db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  initializeOrganizationStore(db);
  initializeOperationStore(db);
  initializeProcedureRegistry(db);
  const procedureDefinition = {
    organizationId: "founder",
    id: "engineering.code-review",
    version: "1.0.0",
    title: "Engineering code review",
    domain: "engineering",
    ownerRole: "operations-manager",
    lifecycle: "draft" as const,
    trigger: "A code change is ready for review",
    purpose: "Verify a proposed engineering change",
    scope: "Founder organization software repositories",
    exclusions: [],
    applicableRiskClasses: ["low", "moderate", "high"],
    requiredInputContracts: ["engineering.change.v1"],
    preconditions: ["The change is linked to an operation"],
    steps: [{
      id: "inspect-change",
      order: 1,
      title: "Inspect the change",
      instructions: "Review the diff and relevant tests",
      responsibleRole: "engineering-reviewer",
      requiredSkillRefs: [],
      toolRefs: ["repository.read"],
      permissionRefs: ["repository.read"],
      outputContracts: ["engineering.review.v1"],
      evidenceRequired: ["review-report"]
    }],
    acceptanceCriteria: [{
      id: "review-recorded",
      description: "Review findings are recorded",
      mandatory: true,
      verificationMethod: "independent_agent",
      evidenceType: "review"
    }],
    exceptionRules: ["Escalate missing context or security concerns"],
    recoveryPlan: "Return the operation to planning with review findings",
    evaluationSuiteRef: "evals.code-review.v1",
    createdBy: "founder",
    createdAt: timestamp
  };
  const content = {
    organizationId: procedureDefinition.organizationId,
    id: procedureDefinition.id,
    version: procedureDefinition.version,
    title: procedureDefinition.title,
    domain: procedureDefinition.domain,
    ownerRole: procedureDefinition.ownerRole,
    trigger: procedureDefinition.trigger,
    purpose: procedureDefinition.purpose,
    scope: procedureDefinition.scope,
    exclusions: procedureDefinition.exclusions,
    applicableRiskClasses: procedureDefinition.applicableRiskClasses,
    requiredInputContracts: procedureDefinition.requiredInputContracts,
    preconditions: procedureDefinition.preconditions,
    steps: procedureDefinition.steps,
    acceptanceCriteria: procedureDefinition.acceptanceCriteria,
    exceptionRules: procedureDefinition.exceptionRules,
    recoveryPlan: procedureDefinition.recoveryPlan,
    evaluationSuiteRef: procedureDefinition.evaluationSuiteRef
  };
  registerProcedureVersion(db, {
    ...procedureDefinition,
    contentDigest: createHash("sha256").update(JSON.stringify(content)).digest("hex")
  });
  recordProcedureReview(db, {
    organizationId: "founder",
    procedureId: "engineering.code-review",
    version: "1.0.0",
    reviewerId: "procedure-reviewer",
    decision: "approved",
    checklistPassed: true,
    securityReviewPassed: true,
    reportRef: "artifact://procedure-review/1",
    findings: [],
    reviewedAt: timestamp
  });
  transitionProcedureLifecycle(db, {
    organizationId: "founder",
    procedureId: "engineering.code-review",
    version: "1.0.0",
    target: "reviewed",
    actorId: "procedure-reviewer",
    reason: "Checklist passed",
    occurredAt: timestamp
  });
  transitionProcedureLifecycle(db, {
    organizationId: "founder",
    procedureId: "engineering.code-review",
    version: "1.0.0",
    target: "approved",
    actorId: "procedure-approver",
    reason: "Independent review approved",
    occurredAt: timestamp
  });
  const publicationRequest = createProcedurePublicationRequest(db, {
    organizationId: "founder",
    ventureId: "sandbox",
    procedureId: "engineering.code-review",
    version: "1.0.0",
    reason: "Author requests publication after independent review",
    requestedBy: "founder",
    requestedAt: timestamp
  });
  decideProcedurePublication(db, {
    organizationId: "founder",
    ventureId: "sandbox",
    requestId: publicationRequest.id,
    decision: "approved",
    reason: "Independent human approved the exact procedure payload",
    actorId: "publication-approver",
    actorType: "human",
    occurredAt: timestamp
  });
  return db;
}

function intake(idempotencyKey = randomUUID()) {
  return {
    scope,
    objective: "Prepare an engineering review",
    category: "engineering",
    requestedBy: "founder",
    idempotencyKey
  };
}

function classify(db: Database.Database, operationId: string) {
  return classifyOperation(db, {
    operationId,
    expectedVersion: 1,
    risk: "moderate",
    procedure: { procedureId: "engineering.code-review", version: "1.0.0" },
    acceptanceCriteria: [{
      id: "review-recorded",
      description: "Review findings are recorded",
      verificationMethod: "independent_agent",
      evidenceType: "review"
    }],
    actorId: "founder",
    reason: "Classification complete",
    occurredAt: timestamp
  });
}

function transition(db: Database.Database, operationId: string, expectedVersion: number, from: OperationStatus, to: OperationStatus, guards: TransitionGuards = {}) {
  return transitionOperation(db, {
    operationId,
    expectedVersion,
    from,
    to,
    actorId: "operations-manager",
    reason: `Move operation to ${to}`,
    occurredAt: timestamp
  }, guards);
}

test("creates durable scoped operations and replays idempotent intake", () => {
  const db = setup();
  try {
    const request = intake();
    const first = createOperation(db, request, timestamp);
    const replay = createOperation(db, request, timestamp);
    assert.equal(first.operation.status, "received");
    assert.equal(first.operation.version, 1);
    assert.equal(first.replayed, false);
    assert.equal(replay.replayed, true);
    assert.equal(replay.operation.id, first.operation.id);
  } finally {
    db.close();
  }
});

test("rejects reuse of an operation idempotency key with changed input", () => {
  const db = setup();
  try {
    const request = intake();
    createOperation(db, request, timestamp);
    assert.throws(
      () => createOperation(db, { ...request, objective: "A different objective" }, timestamp),
      (error: unknown) => error instanceof OperationTransitionError && error.code === "IDEMPOTENCY_CONFLICT"
    );
  } finally {
    db.close();
  }
});

test("operation classification requires a published organization-owned procedure", () => {
  const db = setup();
  try {
    const created = createOperation(db, intake(), timestamp).operation;
    assert.throws(
      () => classifyOperation(db, {
        operationId: created.id,
        expectedVersion: 1,
        risk: "moderate",
        procedure: { procedureId: "missing.procedure", version: "1.0.0" },
        acceptanceCriteria: [{
          id: "review-recorded",
          description: "Review findings are recorded",
          verificationMethod: "independent_agent",
          evidenceType: "review"
        }],
        actorId: "founder",
        reason: "Attempt classification without SOP",
        occurredAt: timestamp
      }),
      (error: unknown) => error instanceof ProcedureRegistryError && error.code === "PROCEDURE_VERSION_NOT_FOUND"
    );
  } finally {
    db.close();
  }
});

test("classifies an operation and pins its procedure and acceptance criteria", () => {
  const db = setup();
  try {
    const created = createOperation(db, intake(), timestamp).operation;
    const result = classify(db, created.id);
    assert.equal(result.status, "classified");
    assert.equal(result.version, 2);
    assert.deepEqual(result.procedure, { procedureId: "engineering.code-review", version: "1.0.0" });
    assert.equal(result.acceptanceCriteria.length, 1);
  } finally {
    db.close();
  }
});

test("rejects stale classification and invalid state transitions", () => {
  const db = setup();
  try {
    const created = createOperation(db, intake(), timestamp).operation;
    classify(db, created.id);
    assert.throws(
      () => classify(db, created.id),
      (error: unknown) => error instanceof OperationTransitionError && error.code === "VERSION_CONFLICT"
    );
    assert.throws(
      () => transition(db, created.id, 2, "classified", "running", {
        authorizationSatisfied: true,
        executionLeaseAcquired: true
      }),
      (error: unknown) => error instanceof OperationTransitionError && error.code === "TRANSITION_NOT_ALLOWED"
    );
  } finally {
    db.close();
  }
});

test("persists validated transitions and increments optimistic version", () => {
  const db = setup();
  try {
    const created = createOperation(db, intake(), timestamp).operation;
    classify(db, created.id);
    const assessing = transition(db, created.id, 2, "classified", "assessing");
    assert.equal(assessing.status, "assessing");
    assert.equal(assessing.version, 3);
    const planning = transition(db, created.id, 3, "assessing", "planning");
    assert.equal(planning.status, "planning");
    assert.equal(planning.version, 4);
    const transitions = listOperationTransitions(db, created.id);
    assert.equal(transitions.length, 3);
    assert.deepEqual(transitions.map(({ from, to, versionBefore, versionAfter }) => ({ from, to, versionBefore, versionAfter })), [
      { from: "received", to: "classified", versionBefore: 1, versionAfter: 2 },
      { from: "classified", to: "assessing", versionBefore: 2, versionAfter: 3 },
      { from: "assessing", to: "planning", versionBefore: 3, versionAfter: 4 }
    ]);
    assert.equal(getOperation(db, created.id)?.status, "planning");
  } finally {
    db.close();
  }
});

test("requires trusted guards before ready and completion", () => {
  const db = setup();
  try {
    const created = createOperation(db, intake(), timestamp).operation;
    classify(db, created.id);
    transition(db, created.id, 2, "classified", "assessing");
    transition(db, created.id, 3, "assessing", "planning");
    assert.throws(
      () => transition(db, created.id, 4, "planning", "ready"),
      (error: unknown) => error instanceof OperationTransitionError && error.code === "PREREQUISITES_NOT_SATISFIED"
    );
    const ready = transition(db, created.id, 4, "planning", "ready", {
      prerequisitesSatisfied: true,
      authorizationSatisfied: true,
      budgetAvailable: true
    });
    assert.equal(ready.status, "ready");
  } finally {
    db.close();
  }
});

test("isolates operation listing by organization and venture", () => {
  const db = setup();
  try {
    createOperation(db, intake(), timestamp);
    const anotherVenture = createVenture(db, {
      organizationId: "founder",
      name: "Another Venture",
      slug: "another-venture"
    }, { type: "founder", id: "founder:local" }, timestamp);
    createOperation(db, {
      ...intake(),
      scope: { organizationId: "founder", ventureId: anotherVenture.id }
    }, timestamp);
    assert.equal(listOperations(db, scope).length, 1);
    assert.equal(listOperations(db, { organizationId: "founder", ventureId: anotherVenture.id }).length, 1);
  } finally {
    db.close();
  }
});

test("operation event history is append-only", () => {
  const db = setup();
  try {
    const created = createOperation(db, intake(), timestamp).operation;
    assert.throws(() => db.prepare("UPDATE operation_events SET event_type='rewritten' WHERE operation_id=?").run(created.id));
    assert.throws(() => db.prepare("DELETE FROM operation_events WHERE operation_id=?").run(created.id));
  } finally {
    db.close();
  }
});

test("rejects operation persistence for a nonexistent organization/venture scope", () => {
  const db = setup();
  try {
    assert.throws(() => createOperation(db, {
      ...intake(),
      scope: { organizationId: "missing-org", ventureId: "missing-venture" }
    }, timestamp));
  } finally {
    db.close();
  }
});
