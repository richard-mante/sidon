import type { AgentLifecycle, SkillCategory, SkillLifecycle } from "@sidon/contracts";

export type SkillPromotionGuards = {
  evaluationPassed?: boolean;
  reviewerApproved?: boolean;
  provenanceVerified?: boolean;
  dependenciesCompatible?: boolean;
  humanApproval?: boolean;
};

export type GovernanceCheck = {
  allowed: boolean;
  code: "ALLOWED" | "TRANSITION_NOT_ALLOWED" | "EVALUATION_REQUIRED" |
    "REVIEW_REQUIRED" | "PROVENANCE_UNVERIFIED" | "DEPENDENCY_INCOMPATIBLE" |
    "HUMAN_APPROVAL_REQUIRED" | "ACTIVATION_AUTHORIZATION_REQUIRED";
  message: string;
};

const skillTransitions: Readonly<Record<SkillLifecycle, readonly SkillLifecycle[]>> = {
  discovered: ["draft", "rejected"],
  draft: ["evaluated", "rejected"],
  evaluated: ["draft", "approved", "rejected"],
  approved: ["draft", "published"],
  published: ["monitored", "deprecated"],
  monitored: ["deprecated"],
  deprecated: [],
  rejected: []
};

const agentTransitions: Readonly<Record<AgentLifecycle, readonly AgentLifecycle[]>> = {
  proposed: ["evaluating"],
  evaluating: ["active", "suspended"],
  active: ["suspended", "retired"],
  suspended: ["evaluating", "active", "retired"],
  retired: []
};

function deny(code: GovernanceCheck["code"], message: string): GovernanceCheck {
  return { allowed: false, code, message };
}

export function evaluateSkillLifecycleTransition(
  current: SkillLifecycle,
  target: SkillLifecycle,
  category: SkillCategory,
  guards: SkillPromotionGuards = {}
): GovernanceCheck {
  if (!skillTransitions[current].includes(target)) {
    return deny("TRANSITION_NOT_ALLOWED", `Skill lifecycle cannot move from ${current} to ${target}.`);
  }
  if (target === "evaluated" && !guards.evaluationPassed) {
    return deny("EVALUATION_REQUIRED", "A passing evaluation is required before a skill can be marked evaluated.");
  }
  if (target === "approved") {
    if (!guards.evaluationPassed) return deny("EVALUATION_REQUIRED", "A passing evaluation is required before approval.");
    if (!guards.reviewerApproved) return deny("REVIEW_REQUIRED", "Independent reviewer approval is required.");
    if (!guards.provenanceVerified) return deny("PROVENANCE_UNVERIFIED", "Skill provenance and usage rights must be verified.");
    if (!guards.dependenciesCompatible) return deny("DEPENDENCY_INCOMPATIBLE", "Skill dependencies and contracts must be compatible.");
    if (category === "advanced" && !guards.humanApproval) {
      return deny("HUMAN_APPROVAL_REQUIRED", "Advanced skills require explicit human approval.");
    }
  }
  if (target === "published" && !guards.humanApproval && category === "advanced") {
    return deny("HUMAN_APPROVAL_REQUIRED", "Publishing an advanced skill requires explicit human approval.");
  }
  return { allowed: true, code: "ALLOWED", message: "The skill lifecycle transition is valid." };
}

export type AgentActivationGuards = {
  evaluationPassed?: boolean;
  authorized?: boolean;
};

export function evaluateAgentLifecycleTransition(
  current: AgentLifecycle,
  target: AgentLifecycle,
  guards: AgentActivationGuards = {}
): GovernanceCheck {
  if (!agentTransitions[current].includes(target)) {
    return deny("TRANSITION_NOT_ALLOWED", `Agent lifecycle cannot move from ${current} to ${target}.`);
  }
  if (target === "active" && !guards.evaluationPassed) {
    return deny("EVALUATION_REQUIRED", "A passing agent evaluation is required before activation.");
  }
  if ((target === "active" || target === "retired") && !guards.authorized) {
    return deny("ACTIVATION_AUTHORIZATION_REQUIRED", "An authorized lifecycle decision is required.");
  }
  return { allowed: true, code: "ALLOWED", message: "The agent lifecycle transition is valid." };
}

export function allowedSkillTargets(current: SkillLifecycle): readonly SkillLifecycle[] {
  return skillTransitions[current];
}

export function allowedAgentTargets(current: AgentLifecycle): readonly AgentLifecycle[] {
  return agentTransitions[current];
}
