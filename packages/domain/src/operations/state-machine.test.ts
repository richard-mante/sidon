import assert from "node:assert/strict";
import test from "node:test";
import type { OperationTransition } from "@sidon/contracts";
import { allowedOperationTargets, evaluateOperationTransition } from "./state-machine.js";

const command = (from: OperationTransition["from"], to: OperationTransition["to"], expectedVersion = 1): OperationTransition => ({
  operationId: "00000000-0000-4000-8000-000000000001",
  expectedVersion,
  from,
  to,
  actorId: "operations-manager",
  reason: "Test transition",
  occurredAt: "2026-12-05T00:00:00.000Z"
});

test("rejects stale operation versions", () => {
  const result = evaluateOperationTransition("planning", 2, command("planning", "ready", 1), {
    prerequisitesSatisfied: true,
    authorizationSatisfied: true,
    budgetAvailable: true
  });
  assert.equal(result.code, "VERSION_CONFLICT");
});

test("rejects a transition whose source state is stale", () => {
  const result = evaluateOperationTransition("assessing", 1, command("planning", "ready"), {});
  assert.equal(result.code, "STATE_MISMATCH");
});

test("rejects illegal state jumps", () => {
  const result = evaluateOperationTransition("received", 1, command("received", "running"), {
    authorizationSatisfied: true,
    executionLeaseAcquired: true
  });
  assert.equal(result.code, "TRANSITION_NOT_ALLOWED");
});

test("requires prerequisites, authorization and budget before ready", () => {
  const cmd = command("planning", "ready");
  assert.equal(evaluateOperationTransition("planning", 1, cmd).code, "PREREQUISITES_NOT_SATISFIED");
  assert.equal(evaluateOperationTransition("planning", 1, cmd, { prerequisitesSatisfied: true }).code, "AUTHORIZATION_REQUIRED");
  assert.equal(evaluateOperationTransition("planning", 1, cmd, {
    prerequisitesSatisfied: true,
    authorizationSatisfied: true
  }).code, "BUDGET_UNAVAILABLE");
  assert.equal(evaluateOperationTransition("planning", 1, cmd, {
    prerequisitesSatisfied: true,
    authorizationSatisfied: true,
    budgetAvailable: true
  }).allowed, true);
});

test("requires authorization and execution lease before running", () => {
  const cmd = command("ready", "running");
  assert.equal(evaluateOperationTransition("ready", 1, cmd).code, "AUTHORIZATION_REQUIRED");
  assert.equal(evaluateOperationTransition("ready", 1, cmd, { authorizationSatisfied: true }).code, "EXECUTION_LEASE_REQUIRED");
  assert.equal(evaluateOperationTransition("ready", 1, cmd, {
    authorizationSatisfied: true,
    executionLeaseAcquired: true
  }).allowed, true);
});

test("requires acceptance and verification before completed", () => {
  const cmd = command("verifying", "completed");
  assert.equal(evaluateOperationTransition("verifying", 1, cmd).code, "ACCEPTANCE_CRITERIA_FAILED");
  assert.equal(evaluateOperationTransition("verifying", 1, cmd, { mandatoryCriteriaPassed: true }).code, "VERIFICATION_REQUIRED");
  assert.equal(evaluateOperationTransition("verifying", 1, cmd, {
    mandatoryCriteriaPassed: true,
    verificationSatisfied: true
  }).allowed, true);
});

test("requires documented partial outcome and owner decision", () => {
  const cmd = command("running", "partially_completed");
  assert.equal(evaluateOperationTransition("running", 1, cmd).code, "PARTIAL_OUTCOME_REQUIRED");
  assert.equal(evaluateOperationTransition("running", 1, cmd, { partialOutcomeDocumented: true }).code, "OWNER_DECISION_REQUIRED");
  assert.equal(evaluateOperationTransition("running", 1, cmd, {
    partialOutcomeDocumented: true,
    ownerDecisionRecorded: true
  }).allowed, true);
});

test("terminal states expose no outgoing transitions", () => {
  assert.deepEqual(allowedOperationTargets("completed"), []);
  assert.deepEqual(allowedOperationTargets("rejected"), []);
  assert.deepEqual(allowedOperationTargets("failed"), []);
});
