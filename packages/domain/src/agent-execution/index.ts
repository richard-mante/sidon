import type { AgentAssignmentStatus, AgentRunStatus } from "@sidon/contracts";

export type ExecutionTransitionCheck = {
  allowed: boolean;
  code: "ALLOWED" | "TRANSITION_NOT_ALLOWED" | "FOUNDER_DECISION_REQUIRED" |
    "DEPENDENCIES_INCOMPLETE" | "CAPABILITIES_UNAVAILABLE" | "BUDGET_UNAVAILABLE" |
    "EXECUTION_LEASE_REQUIRED" | "APPROVAL_REQUIRED" | "VERIFICATION_REQUIRED" |
    "CANCELLATION_REQUIRED";
  message: string;
};
export type AssignmentTransitionGuards = {
  founderDecisionRecorded?: boolean;
  dependenciesComplete?: boolean;
  capabilitiesAvailable?: boolean;
  budgetAvailable?: boolean;
  executionLeaseAcquired?: boolean;
  verificationPassed?: boolean;
  cancellationRequested?: boolean;
};
export type RunTransitionGuards = {
  authorizationSatisfied?: boolean;
  executionLeaseAcquired?: boolean;
  approvalSatisfied?: boolean;
  verificationPassed?: boolean;
  cancellationRequested?: boolean;
};

const assignmentTransitions: Readonly<Record<AgentAssignmentStatus, readonly AgentAssignmentStatus[]>> = {
  proposed: ["approved", "rejected", "cancelled"],
  approved: ["ready", "blocked", "cancelled"],
  ready: ["active", "blocked", "cancelled"],
  active: ["ready", "blocked", "completed", "failed", "cancelled"],
  blocked: ["approved", "ready", "cancelled"],
  completed: [], failed: [], cancelled: [], rejected: []
};
const runTransitions: Readonly<Record<AgentRunStatus, readonly AgentRunStatus[]>> = {
  queued: ["starting", "cancelled"],
  starting: ["running", "blocked", "failed", "cancelled", "interrupted"],
  running: ["awaiting_approval", "blocked", "verifying", "failed", "cancelled", "interrupted"],
  awaiting_approval: ["running", "blocked", "cancelled"],
  blocked: ["starting", "cancelled", "failed"],
  verifying: ["completed", "blocked", "failed"],
  completed: [], failed: [], cancelled: [], interrupted: ["starting", "cancelled"]
};
function deny(code: ExecutionTransitionCheck["code"], message: string): ExecutionTransitionCheck {
  return { allowed: false, code, message };
}

export function evaluateAssignmentTransition(
  current: AgentAssignmentStatus, target: AgentAssignmentStatus, guards: AssignmentTransitionGuards = {}
): ExecutionTransitionCheck {
  if (!assignmentTransitions[current].includes(target)) {
    return deny("TRANSITION_NOT_ALLOWED", `Assignment cannot move from ${current} to ${target}.`);
  }
  if ((target === "approved" || target === "rejected") && !guards.founderDecisionRecorded) {
    return deny("FOUNDER_DECISION_REQUIRED", "An authenticated founder decision is required.");
  }
  if (target === "ready") {
    if (!guards.dependenciesComplete) return deny("DEPENDENCIES_INCOMPLETE", "All assignment dependencies must be complete.");
    if (!guards.capabilitiesAvailable) return deny("CAPABILITIES_UNAVAILABLE", "The required agent capabilities are unavailable.");
    if (!guards.budgetAvailable) return deny("BUDGET_UNAVAILABLE", "A valid budget reservation is required.");
  }
  if (target === "active" && !guards.executionLeaseAcquired) {
    return deny("EXECUTION_LEASE_REQUIRED", "A current execution lease is required before activating an assignment.");
  }
  if (target === "completed" && !guards.verificationPassed) {
    return deny("VERIFICATION_REQUIRED", "Independent acceptance verification is required before completing an assignment.");
  }
  if (target === "cancelled" && !guards.cancellationRequested) {
    return deny("CANCELLATION_REQUIRED", "An authorized cancellation request is required.");
  }
  return { allowed: true, code: "ALLOWED", message: "The assignment transition is valid for the supplied guards." };
}

export function evaluateAgentRunTransition(
  current: AgentRunStatus, target: AgentRunStatus, guards: RunTransitionGuards = {}
): ExecutionTransitionCheck {
  if (!runTransitions[current].includes(target)) {
    return deny("TRANSITION_NOT_ALLOWED", `Run cannot move from ${current} to ${target}.`);
  }
  if ((target === "starting" || target === "running") && !guards.authorizationSatisfied) {
    return deny("FOUNDER_DECISION_REQUIRED", "A current assignment authorization is required before execution.");
  }
  if (target === "running" && !guards.executionLeaseAcquired) {
    return deny("EXECUTION_LEASE_REQUIRED", "A current execution lease is required before the run can execute.");
  }
  if (target === "running" && current === "awaiting_approval" && !guards.approvalSatisfied) {
    return deny("APPROVAL_REQUIRED", "The pending approval has not been satisfied.");
  }
  if (target === "completed" && !guards.verificationPassed) {
    return deny("VERIFICATION_REQUIRED", "A run cannot complete before independent verification passes.");
  }
  if (target === "cancelled" && !guards.cancellationRequested) {
    return deny("CANCELLATION_REQUIRED", "An authorized cancellation request is required.");
  }
  return { allowed: true, code: "ALLOWED", message: "The run transition is valid for the supplied guards." };
}
export function allowedAssignmentTargets(current: AgentAssignmentStatus): readonly AgentAssignmentStatus[] {
  return assignmentTransitions[current];
}
export function allowedAgentRunTargets(current: AgentRunStatus): readonly AgentRunStatus[] {
  return runTransitions[current];
}
