import type { ProcedureLifecycle } from "@sidon/contracts";

export type ProcedureGuards = {
  checklistPassed?: boolean;
  independentReviewApproved?: boolean;
  securityReviewPassed?: boolean;
  humanApproval?: boolean;
  publicationRequestId?: string;
  publicationPayloadDigest?: string;
};

export type ProcedureTransitionCheck = {
  allowed: boolean;
  code: "ALLOWED" | "TRANSITION_NOT_ALLOWED" | "CHECKLIST_REQUIRED" |
    "INDEPENDENT_REVIEW_REQUIRED" | "SECURITY_REVIEW_REQUIRED" | "HUMAN_APPROVAL_REQUIRED";
  message: string;
};

const transitions: Readonly<Record<ProcedureLifecycle, readonly ProcedureLifecycle[]>> = {
  proposed: ["draft", "rejected"],
  draft: ["reviewed", "rejected"],
  reviewed: ["approved", "rejected"],
  approved: ["published"],
  published: ["monitored", "deprecated"],
  monitored: ["deprecated"],
  deprecated: ["retired"],
  retired: [],
  rejected: []
};

function deny(code: ProcedureTransitionCheck["code"], message: string): ProcedureTransitionCheck {
  return { allowed: false, code, message };
}

export function evaluateProcedureTransition(
  current: ProcedureLifecycle,
  target: ProcedureLifecycle,
  guards: ProcedureGuards = {},
  requiresSecurityReview = false
): ProcedureTransitionCheck {
  if (!transitions[current].includes(target)) {
    return deny("TRANSITION_NOT_ALLOWED", `Procedure lifecycle cannot move from ${current} to ${target}.`);
  }
  if (target === "reviewed" && !guards.checklistPassed) {
    return deny("CHECKLIST_REQUIRED", "The procedure review checklist must pass.");
  }
  if (target === "approved") {
    if (!guards.checklistPassed || !guards.independentReviewApproved) {
      return deny("INDEPENDENT_REVIEW_REQUIRED", "An approved independent procedure review is required.");
    }
    if (requiresSecurityReview && !guards.securityReviewPassed) {
      return deny("SECURITY_REVIEW_REQUIRED", "The procedure requires a passing security review.");
    }
  }
  if (target === "published" && !guards.humanApproval) {
    return deny("HUMAN_APPROVAL_REQUIRED", "An authorized human must approve publication of the procedure.");
  }
  return { allowed: true, code: "ALLOWED", message: "The procedure lifecycle transition is valid." };
}

export function allowedProcedureTargets(current: ProcedureLifecycle): readonly ProcedureLifecycle[] {
  return transitions[current];
}
