import type {
  ActionClass,
  ApprovalRequest,
  PermissionGrant,
  PolicyActionRequest,
  PolicyEnvironment
} from "@sidon/contracts";

export type ApprovalSnapshot = ApprovalRequest & {
  status: "pending" | "approved" | "denied" | "revoked" | "expired";
  decidedBy?: string;
  decidedAt?: string;
};

export type PolicyContext = {
  now: string;
  budgetAvailable: boolean;
  emergencyStop: boolean;
  humanConfirmationDigest?: string;
  approval?: ApprovalSnapshot;
};

export type PolicyDecision = {
  outcome: "allow" | "deny" | "approval_required";
  code:
    | "ALLOWED"
    | "EMERGENCY_STOP"
    | "BUDGET_EXCEEDED"
    | "CLASS_E_HUMAN_ONLY"
    | "PERMISSION_DENIED"
    | "NO_PERMISSION_GRANT"
    | "APPROVAL_REQUIRED"
    | "APPROVAL_DENIED"
    | "APPROVAL_EXPIRED"
    | "APPROVAL_PAYLOAD_MISMATCH";
  reason: string;
  matchedGrantId?: string;
  approvalId?: string;
};

const riskRank = { low: 0, moderate: 1, high: 2, critical: 3 } as const;

function result(
  outcome: PolicyDecision["outcome"],
  code: PolicyDecision["code"],
  reason: string,
  matchedGrantId?: string,
  approvalId?: string
): PolicyDecision {
  return {
    outcome,
    code,
    reason,
    ...(matchedGrantId ? { matchedGrantId } : {}),
    ...(approvalId ? { approvalId } : {})
  };
}

function scopeMatches(grant: PermissionGrant, request: PolicyActionRequest): boolean {
  return grant.scope.organizationId === request.scope.organizationId
    && grant.scope.ventureId === request.scope.ventureId
    && (grant.scope.projectId === undefined || grant.scope.projectId === request.scope.projectId);
}

function grantMatchesBase(grant: PermissionGrant, request: PolicyActionRequest, now: string): boolean {
  return grant.subjectType === request.actorType
    && grant.subjectId === request.actorId
    && scopeMatches(grant, request)
    && grant.actionTypes.includes(request.actionType)
    && grant.toolRefs.includes(request.toolRef)
    && grant.environments.includes(request.environment as PolicyEnvironment)
    && Date.parse(grant.issuedAt) <= Date.parse(now)
    && Date.parse(grant.expiresAt) > Date.parse(now);
}

function grantMatches(grant: PermissionGrant, request: PolicyActionRequest, now: string): boolean {
  return grantMatchesBase(grant, request, now)
    && riskRank[request.risk] <= riskRank[grant.riskCeiling];
}

function approvalMatches(approval: ApprovalSnapshot, request: PolicyActionRequest): boolean {
  return approval.operationId === request.operationId
    && approval.scope.organizationId === request.scope.organizationId
    && approval.scope.ventureId === request.scope.ventureId
    && approval.scope.projectId === request.scope.projectId
    && approval.requestedBy === request.actorId
    && approval.actionType === request.actionType
    && approval.payloadDigest === request.payloadDigest
    && approval.estimatedCost.amount === request.estimatedCost.amount
    && approval.estimatedCost.currency.toUpperCase() === request.estimatedCost.currency.toUpperCase()
    && approval.policyVersion === request.policyVersion;
}

function approvalDecision(
  request: PolicyActionRequest,
  context: PolicyContext,
  grantId: string
): PolicyDecision {
  const approval = context.approval;
  if (!approval) return result("approval_required", "APPROVAL_REQUIRED", "A human approval is required for this action.", grantId);
  if (!approvalMatches(approval, request)) {
    return result("deny", "APPROVAL_PAYLOAD_MISMATCH", "The approval does not match this operation, scope, action, policy version and exact payload.", grantId, approval.id);
  }
  if (approval.status === "denied" || approval.status === "revoked") {
    return result("deny", "APPROVAL_DENIED", "The required approval was denied or revoked.", grantId, approval.id);
  }
  if (approval.status === "expired" || Date.parse(approval.expiresAt) <= Date.parse(context.now)) {
    return result("deny", "APPROVAL_EXPIRED", "The required approval has expired.", grantId, approval.id);
  }
  if (approval.status !== "approved") {
    return result("approval_required", "APPROVAL_REQUIRED", "The action is awaiting human approval.", grantId, approval.id);
  }
  if (!approval.decidedBy || approval.decidedBy === request.actorId) {
    return result("deny", "APPROVAL_DENIED", "The action requester cannot approve their own consequential action.", grantId, approval.id);
  }
  return result("allow", "ALLOWED", "Permission and exact-payload approval checks passed.", grantId, approval.id);
}

export function evaluatePolicyAction(
  request: PolicyActionRequest,
  grants: readonly PermissionGrant[],
  context: PolicyContext
): PolicyDecision {
  if (context.emergencyStop) return result("deny", "EMERGENCY_STOP", "SIDON emergency stop is active.");
  if (!context.budgetAvailable) return result("deny", "BUDGET_EXCEEDED", "The applicable budget or quota is unavailable.");
  if (request.actionClass === "E" && request.actorType !== "founder") {
    return result("deny", "CLASS_E_HUMAN_ONLY", "Security and governance actions are restricted to authorized human administrators.");
  }

  const matching = grants.filter(grant => grantMatchesBase(grant, request, context.now));
  const explicitDeny = matching.find(grant => grant.effect === "deny");
  if (explicitDeny) return result("deny", "PERMISSION_DENIED", "An explicit deny grant overrides allow grants.", explicitDeny.id);

  const grant = matching.find(item => item.effect === "allow" && grantMatches(item, request, context.now));
  if (!grant) return result("deny", "NO_PERMISSION_GRANT", "No active permission grant matches this actor, scope, action, tool, environment and risk.");

  const approvalRequired = grant.requiresApproval || request.actionClass === "D" || request.actionClass === "E";
  if (approvalRequired && request.actorType === "founder" && context.humanConfirmationDigest === request.payloadDigest) {
    return result("allow", "ALLOWED", "The founder explicitly confirmed this exact consequential action payload.", grant.id);
  }
  if (approvalRequired) return approvalDecision(request, context, grant.id);
  return result("allow", "ALLOWED", "A matching active permission grant authorizes this bounded action.", grant.id);
}

export function isConsequentialActionClass(actionClass: ActionClass): boolean {
  return actionClass === "D" || actionClass === "E";
}
