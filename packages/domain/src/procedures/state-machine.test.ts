import assert from "node:assert/strict";
import test from "node:test";
import { allowedProcedureTargets, evaluateProcedureTransition } from "./state-machine.js";

test("procedures cannot skip draft and review", () => {
  assert.equal(evaluateProcedureTransition("proposed", "published").code, "TRANSITION_NOT_ALLOWED");
  assert.equal(evaluateProcedureTransition("draft", "reviewed").code, "CHECKLIST_REQUIRED");
});

test("procedure approval requires independent review and applicable security review", () => {
  assert.equal(evaluateProcedureTransition("reviewed", "approved", {
    checklistPassed: true,
    independentReviewApproved: true
  }, true).code, "SECURITY_REVIEW_REQUIRED");
  assert.equal(evaluateProcedureTransition("reviewed", "approved", {
    checklistPassed: true,
    independentReviewApproved: true,
    securityReviewPassed: true
  }, true).allowed, true);
});

test("procedure publication requires human approval", () => {
  assert.equal(evaluateProcedureTransition("approved", "published").code, "HUMAN_APPROVAL_REQUIRED");
  assert.equal(evaluateProcedureTransition("approved", "published", { humanApproval: true }).allowed, true);
});

test("reviewed and approved procedure versions are not edited in place", () => {
  assert.equal(evaluateProcedureTransition("reviewed", "draft").code, "TRANSITION_NOT_ALLOWED");
  assert.equal(evaluateProcedureTransition("approved", "draft").code, "TRANSITION_NOT_ALLOWED");
});

test("retired and rejected procedures are terminal", () => {
  assert.deepEqual(allowedProcedureTargets("retired"), []);
  assert.deepEqual(allowedProcedureTargets("rejected"), []);
});
