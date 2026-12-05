import type { OperationStatus, OperationTransition } from "@sidon/contracts";

export type TransitionGuards = {
  prerequisitesSatisfied?: boolean;
  authorizationSatisfied?: boolean;
  budgetAvailable?: boolean;
  executionLeaseAcquired?: boolean;
  mandatoryCriteriaPassed?: boolean;
  verificationSatisfied?: boolean;
  partialOutcomeDocumented?: boolean;
  ownerDecisionRecorded?: boolean;
};

export type TransitionCheck = {
  allowed: boolean;
  code:
    | "ALLOWED"
    | "VERSION_CONFLICT"
    | "STATE_MISMATCH"
    | "TRANSITION_NOT_ALLOWED"
    | "PREREQUISITES_NOT_SATISFIED"
    | "AUTHORIZATION_REQUIRED"
    | "BUDGET_UNAVAILABLE"
    | "EXECUTION_LEASE_REQUIRED"
    | "ACCEPTANCE_CRITERIA_FAILED"
    | "VERIFICATION_REQUIRED"
    | "PARTIAL_OUTCOME_REQUIRED"
    | "OWNER_DECISION_REQUIRED";
  message: string;
};

const transitions: Readonly<Record<OperationStatus, readonly OperationStatus[]>> = {
  received: ["classified", "rejected", "cancelled"],
  classified: ["assessing", "needs_clarification", "blocked", "rejected", "cancelled"],
  assessing: ["planning", "needs_clarification", "blocked", "rejected", "escalated"],
  needs_clarification: ["assessing", "cancelled", "escalated"],
  planning: ["awaiting_approval", "ready", "blocked", "escalated", "cancelled"],
  awaiting_approval: ["ready", "rejected", "blocked", "suspended", "escalated"],
  ready: ["running", "cancelled", "suspended", "blocked"],
  running: ["verifying", "partially_completed", "blocked", "failed", "cancelled", "suspended", "escalated"],
  verifying: ["under_review", "planning", "completed", "partially_completed", "failed", "escalated"],
  under_review: ["completed", "partially_completed", "planning", "rejected", "escalated"],
  blocked: ["assessing", "planning", "ready", "cancelled", "escalated"],
  suspended: ["planning", "ready", "running", "cancelled", "escalated"],
  escalated: ["assessing", "planning", "awaiting_approval", "cancelled", "rejected"],
  completed: [],
  partially_completed: [],
  rejected: [],
  failed: [],
  cancelled: []
};

function denied(code: TransitionCheck["code"], message: string): TransitionCheck {
  return { allowed: false, code, message };
}

export function evaluateOperationTransition(
  currentStatus: OperationStatus,
  currentVersion: number,
  command: OperationTransition,
  guards: TransitionGuards = {}
): TransitionCheck {
  if (command.expectedVersion !== currentVersion) {
    return denied("VERSION_CONFLICT", "The operation changed since this transition was prepared.");
  }
  if (command.from !== currentStatus) {
    return denied("STATE_MISMATCH", "The transition source does not match the current operation state.");
  }
  if (!transitions[currentStatus].includes(command.to)) {
    return denied("TRANSITION_NOT_ALLOWED", `Transition from ${currentStatus} to ${command.to} is not allowed.`);
  }
  if (command.to === "ready") {
    if (!guards.prerequisitesSatisfied) return denied("PREREQUISITES_NOT_SATISFIED", "Required prerequisites are incomplete.");
    if (!guards.authorizationSatisfied) return denied("AUTHORIZATION_REQUIRED", "Required authorization has not been satisfied.");
    if (!guards.budgetAvailable) return denied("BUDGET_UNAVAILABLE", "The operation budget is unavailable or exhausted.");
  }
  if (command.to === "running") {
    if (!guards.authorizationSatisfied) return denied("AUTHORIZATION_REQUIRED", "Current authorization is required before execution.");
    if (!guards.executionLeaseAcquired) return denied("EXECUTION_LEASE_REQUIRED", "A valid execution lease is required.");
  }
  if (command.to === "completed") {
    if (!guards.mandatoryCriteriaPassed) return denied("ACCEPTANCE_CRITERIA_FAILED", "Mandatory acceptance criteria have not passed.");
    if (!guards.verificationSatisfied) return denied("VERIFICATION_REQUIRED", "Required verification has not been completed.");
  }
  if (command.to === "partially_completed") {
    if (!guards.partialOutcomeDocumented) return denied("PARTIAL_OUTCOME_REQUIRED", "The completed and outstanding scope must be documented.");
    if (!guards.ownerDecisionRecorded) return denied("OWNER_DECISION_REQUIRED", "An authorized owner decision is required for partial completion.");
  }
  return { allowed: true, code: "ALLOWED", message: "The transition is valid for the supplied state and guards." };
}

export function allowedOperationTargets(status: OperationStatus): readonly OperationStatus[] {
  return transitions[status];
}
