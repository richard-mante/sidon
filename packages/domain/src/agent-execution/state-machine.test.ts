import assert from "node:assert/strict";
import { test } from "node:test";
import { evaluateAgentRunTransition, evaluateAssignmentTransition } from "./index.js";

test("assignment approval requires a recorded founder decision", () => {
  const result = evaluateAssignmentTransition("proposed", "approved");
  assert.equal(result.allowed, false);
  assert.equal(result.code, "FOUNDER_DECISION_REQUIRED");
});
test("assignment readiness requires dependencies, capabilities and budget", () => {
  const result = evaluateAssignmentTransition("approved", "ready", { dependenciesComplete: true, capabilitiesAvailable: true });
  assert.equal(result.allowed, false);
  assert.equal(result.code, "BUDGET_UNAVAILABLE");
});
test("assignment activation requires an execution lease", () => {
  const result = evaluateAssignmentTransition("ready", "active");
  assert.equal(result.code, "EXECUTION_LEASE_REQUIRED");
});
test("assignment completion requires independent verification", () => {
  const result = evaluateAssignmentTransition("active", "completed");
  assert.equal(result.code, "VERIFICATION_REQUIRED");
});
test("run start requires current assignment authorization", () => {
  const result = evaluateAgentRunTransition("queued", "starting");
  assert.equal(result.code, "FOUNDER_DECISION_REQUIRED");
});
test("run execution requires a lease", () => {
  const result = evaluateAgentRunTransition("starting", "running", { authorizationSatisfied: true });
  assert.equal(result.code, "EXECUTION_LEASE_REQUIRED");
});
test("run cannot resume from approval wait until approval is satisfied", () => {
  const result = evaluateAgentRunTransition("awaiting_approval", "running", {
    authorizationSatisfied: true, executionLeaseAcquired: true, approvalSatisfied: false
  });
  assert.equal(result.code, "APPROVAL_REQUIRED");
});
test("run completion requires independent verification", () => {
  const result = evaluateAgentRunTransition("verifying", "completed");
  assert.equal(result.code, "VERIFICATION_REQUIRED");
});
test("run cancellation requires an explicit cancellation request", () => {
  const result = evaluateAgentRunTransition("queued", "cancelled");
  assert.equal(result.code, "CANCELLATION_REQUIRED");
});
test("terminal runs cannot transition again", () => {
  const result = evaluateAgentRunTransition("completed", "running", {
    authorizationSatisfied: true, executionLeaseAcquired: true
  });
  assert.equal(result.code, "TRANSITION_NOT_ALLOWED");
});
