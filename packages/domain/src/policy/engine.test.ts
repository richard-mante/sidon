import assert from "node:assert/strict";
import test from "node:test";
import type { ApprovalRequest, PermissionGrant, PolicyActionRequest } from "@sidon/contracts";
import { evaluatePolicyAction } from "./engine.js";

const timestamp = "2026-12-05T00:00:00.000Z";
const digest = "e".repeat(64);
const request = (overrides: Partial<PolicyActionRequest> = {}): PolicyActionRequest => ({
  operationId: "00000000-0000-4000-8000-000000000001",
  scope: { organizationId: "founder", ventureId: "sandbox" },
  actorType: "agent",
  actorId: "agent:release",
  actionClass: "B",
  actionType: "repository.branch.write",
  toolRef: "repository.write",
  risk: "moderate",
  environment: "development",
  payloadDigest: digest,
  estimatedCost: { amount: 0, currency: "USD" },
  policyVersion: "1.0.0",
  requestedAt: timestamp,
  ...overrides
});
const grant = (overrides: Partial<PermissionGrant> = {}): PermissionGrant => ({
  id: "grant:release",
  version: 1,
  scope: { organizationId: "founder", ventureId: "sandbox" },
  subjectType: "agent",
  subjectId: "agent:release",
  effect: "allow",
  actionTypes: ["repository.branch.write"],
  toolRefs: ["repository.write"],
  riskCeiling: "moderate",
  environments: ["development"],
  requiresApproval: false,
  issuedBy: "founder",
  issuedAt: timestamp,
  expiresAt: "2027-01-01T00:00:00.000Z",
  ...overrides
});
const context = {
  now: timestamp,
  budgetAvailable: true,
  emergencyStop: false
};

function approval(overrides: Partial<ApprovalRequest> & { status?: "pending" | "approved" | "denied" | "revoked" | "expired"; decidedBy?: string } = {}) {
  return {
    id: "00000000-0000-4000-8000-000000000010",
    operationId: request().operationId,
    scope: request().scope,
    requestedBy: "agent:release",
    actionType: "production.deploy",
    target: "service:api",
    payloadDigest: digest,
    expectedSideEffects: ["Deploy release"],
    estimatedCost: { amount: 0, currency: "USD" },
    policyVersion: "1.0.0",
    requestedAt: timestamp,
    expiresAt: "2026-12-05T01:00:00.000Z",
    status: "approved" as const,
    decidedBy: "founder",
    decidedAt: timestamp,
    ...overrides
  };
}

test("denies actions when no explicit matching grant exists", () => {
  assert.equal(evaluatePolicyAction(request(), [], context).code, "NO_PERMISSION_GRANT");
});

test("allows a matching scoped grant within its risk and environment bounds", () => {
  assert.equal(evaluatePolicyAction(request(), [grant()], context).outcome, "allow");
  assert.equal(evaluatePolicyAction(request({ environment: "production" }), [grant()], context).outcome, "deny");
  assert.equal(evaluatePolicyAction(request({ risk: "high" }), [grant()], context).outcome, "deny");
});

test("explicit deny grants override matching allow grants", () => {
  const deny = grant({ id: "grant:deny", effect: "deny", riskCeiling: "low" });
  assert.equal(evaluatePolicyAction(request(), [grant(), deny], context).code, "PERMISSION_DENIED");
});

test("emergency stop and budget exhaustion deny before permission checks", () => {
  assert.equal(evaluatePolicyAction(request(), [grant()], { ...context, emergencyStop: true }).code, "EMERGENCY_STOP");
  assert.equal(evaluatePolicyAction(request(), [grant()], { ...context, budgetAvailable: false }).code, "BUDGET_EXCEEDED");
});

test("agents cannot perform class E security and governance actions", () => {
  assert.equal(evaluatePolicyAction(request({ actionClass: "E" }), [grant()], context).code, "CLASS_E_HUMAN_ONLY");
});

test("class D actions require approval bound to exact operation and payload", () => {
  const action = request({
    actionClass: "D",
    actionType: "production.deploy",
    toolRef: "deployment.create",
    environment: "production",
    risk: "high"
  });
  const deployGrant = grant({
    actionTypes: ["production.deploy"],
    toolRefs: ["deployment.create"],
    environments: ["production"],
    riskCeiling: "high"
  });
  assert.equal(evaluatePolicyAction(action, [deployGrant], context).code, "APPROVAL_REQUIRED");
  const validApproval = approval({
    operationId: action.operationId,
    scope: action.scope,
    actionType: action.actionType,
    payloadDigest: action.payloadDigest,
    policyVersion: action.policyVersion
  });
  assert.equal(evaluatePolicyAction(action, [deployGrant], { ...context, approval: validApproval }).outcome, "allow");
  assert.equal(evaluatePolicyAction(action, [deployGrant], {
    ...context,
    approval: { ...validApproval, payloadDigest: "f".repeat(64) }
  }).code, "APPROVAL_PAYLOAD_MISMATCH");
  assert.equal(evaluatePolicyAction(action, [deployGrant], {
    ...context,
    approval: { ...validApproval, requestedBy: "another-agent" }
  }).code, "APPROVAL_PAYLOAD_MISMATCH");
});

test("requester cannot approve their own consequential agent action", () => {
  const action = request({ actionClass: "D", actionType: "production.deploy", toolRef: "deployment.create", risk: "high", environment: "production" });
  const deployGrant = grant({ actionTypes: ["production.deploy"], toolRefs: ["deployment.create"], environments: ["production"], riskCeiling: "high" });
  const ownApproval = approval({
    operationId: action.operationId,
    scope: action.scope,
    actionType: action.actionType,
    decidedBy: action.actorId
  });
  assert.equal(evaluatePolicyAction(action, [deployGrant], { ...context, approval: ownApproval }).code, "APPROVAL_DENIED");
});

test("founder confirmation is bound to the exact consequential payload", () => {
  const action = request({ actorType: "founder", actorId: "founder", actionClass: "E" });
  const founderGrant = grant({ subjectType: "founder", subjectId: "founder", actionTypes: [action.actionType], riskCeiling: "critical" });
  assert.equal(evaluatePolicyAction(action, [founderGrant], { ...context, humanConfirmationDigest: digest }).outcome, "allow");
  assert.equal(evaluatePolicyAction(action, [founderGrant], { ...context, humanConfirmationDigest: "f".repeat(64) }).code, "APPROVAL_REQUIRED");
});
