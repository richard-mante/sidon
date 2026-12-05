import assert from "node:assert/strict";
import test from "node:test";
import {
  allowedAgentTargets,
  allowedSkillTargets,
  evaluateAgentLifecycleTransition,
  evaluateSkillLifecycleTransition
} from "./state-machine.js";

test("a skill cannot skip discovery, drafting and evaluation", () => {
  assert.equal(evaluateSkillLifecycleTransition("discovered", "published", "specialist").code, "TRANSITION_NOT_ALLOWED");
  assert.equal(evaluateSkillLifecycleTransition("draft", "evaluated", "specialist").code, "EVALUATION_REQUIRED");
});

test("skill approval requires evaluation, independent review, provenance and compatible dependencies", () => {
  const checks = {
    evaluationPassed: true,
    reviewerApproved: true,
    provenanceVerified: true,
    dependenciesCompatible: true
  };
  assert.equal(evaluateSkillLifecycleTransition("evaluated", "approved", "specialist", checks).allowed, true);
  assert.equal(evaluateSkillLifecycleTransition("evaluated", "approved", "specialist", {
    ...checks,
    provenanceVerified: false
  }).code, "PROVENANCE_UNVERIFIED");
  assert.equal(evaluateSkillLifecycleTransition("evaluated", "approved", "specialist", {
    ...checks,
    reviewerApproved: false
  }).code, "REVIEW_REQUIRED");
});

test("advanced skills require explicit human approval", () => {
  const checks = {
    evaluationPassed: true,
    reviewerApproved: true,
    provenanceVerified: true,
    dependenciesCompatible: true
  };
  assert.equal(evaluateSkillLifecycleTransition("evaluated", "approved", "advanced", checks).code, "HUMAN_APPROVAL_REQUIRED");
  assert.equal(evaluateSkillLifecycleTransition("evaluated", "approved", "advanced", {
    ...checks,
    humanApproval: true
  }).allowed, true);
  assert.equal(evaluateSkillLifecycleTransition("approved", "published", "advanced").code, "HUMAN_APPROVAL_REQUIRED");
  assert.equal(evaluateSkillLifecycleTransition("approved", "published", "advanced", { humanApproval: true }).allowed, true);
});

test("published skills may be monitored or deprecated but not edited in place", () => {
  assert.deepEqual(allowedSkillTargets("published"), ["monitored", "deprecated"]);
  assert.equal(evaluateSkillLifecycleTransition("published", "draft", "specialist").allowed, false);
});

test("agents cannot activate without evaluation and authorization", () => {
  assert.equal(evaluateAgentLifecycleTransition("proposed", "active", {
    evaluationPassed: true,
    authorized: true
  }).code, "TRANSITION_NOT_ALLOWED");
  assert.equal(evaluateAgentLifecycleTransition("evaluating", "active").code, "EVALUATION_REQUIRED");
  assert.equal(evaluateAgentLifecycleTransition("evaluating", "active", { evaluationPassed: true }).code, "ACTIVATION_AUTHORIZATION_REQUIRED");
  assert.equal(evaluateAgentLifecycleTransition("evaluating", "active", {
    evaluationPassed: true,
    authorized: true
  }).allowed, true);
});

test("agent retirement requires an authorized decision", () => {\n  assert.equal(evaluateAgentLifecycleTransition("active", "retired").code, "ACTIVATION_AUTHORIZATION_REQUIRED");\n  assert.equal(evaluateAgentLifecycleTransition("active", "retired", { authorized: true }).allowed, true);\n});\n\ntest("retired agents and deprecated skills are terminal", () => {
  assert.deepEqual(allowedAgentTargets("retired"), []);
  assert.deepEqual(allowedSkillTargets("deprecated"), []);
});
