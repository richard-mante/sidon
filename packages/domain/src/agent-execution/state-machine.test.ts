import assert from "node:assert/strict";
import { test } from "node:test";
import { evaluateAgentRunTransition, evaluateAssignmentTransition } from "./index.js";

test("assignment approval requires a recorded founder decision", () => {
  const result = evaluateAssignmentTransition("proposed", "approved");
  assert.equal(result.allowed, false); assert.equal(result.code, "FOUNDER_DECISION_REQUIRED");
});
test("assignment readiness requires dependencies, capabilities and budget", () => {
  const result = evaluateAssignmentTransition("approved", "ready", { dependenciesComplete: true, capabilitiesAvailable: true });
  assert.equal(result.allowed, false); assert.equal(result.code, "BUDGET_UNAVAILABLE");
});
test("assignment can become ready only when every prerequisite is satisfied", () => {
  const result = evaluateAssignmentTransition("approved", "ready", {
    dependenciesComplete: true, capabilitiesAvailable: true, budgetAvailable: true
  });
  assert.equal(result.allowed, true);
});
test("assignment activation requires an execution lease", () => {
  assert.equal(evaluateAssignmentTransition("ready", "active").code, "EXECUTION_LEASE_REQUIRED");
});
test("assignment completion requires independent verification", () => {
  assert.equal(evaluateAssignmentTransition("active", "completed").code, "VERIFICATION_REQUIRED");
});
test("assignment cancellation requires an explicit request", () => {
  assert.equal(evaluateAssignmentTransition("proposed", "cancelled").code, "CANCELLATION_REQUIRED");
});
test("run start requires current assignment authorization", () => {
  assert.equal(evaluateAgentRunTransition("queued", "starting").code, "FOUNDER_DECISION_REQUIRED");
});
test("run execution requires a lease", () => {
  assert.equal(evaluateAgentRunTransition("starting", "running", { authorizationSatisfied: true }).code, "EXECUTION_LEASE_REQUIRED");
});
test("run can execute only with authorization and a current lease", () => {
  const result = evaluateAgentRunTransition("starting", "running", {
    authorizationSatisfied: true, executionLeaseAcquired: true
  });
  assert.equal(result.allowed, true);
});
test("run cannot resume from approval wait until approval is satisfied", () => {
  assert.equal(evaluateAgentRunTransition("awaiting_approval", "running", {
    authorizationSatisfied: true, executionLeaseAcquired: true, approvalSatisfied: false
  }).code, "APPROVAL_REQUIRED");
});
test("run completion requires independent verification", () => {
  assert.equal(evaluateAgentRunTransition("verifying", "completed").code, "VERIFICATION_REQUIRED");
});
test("run cancellation requires an explicit cancellation request", () => {
  assert.equal(evaluateAgentRunTransition("queued", "cancelled").code, "CANCELLATION_REQUIRED");
});
test("terminal runs cannot transition again", () => {
  assert.equal(evaluateAgentRunTransition("completed", "running", {
    authorizationSatisfied: true, executionLeaseAcquired: true
  }).code, "TRANSITION_NOT_ALLOWED");
});
