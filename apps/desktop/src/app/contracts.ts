import { z } from "zod";
import type { AgentAssignmentRecord, AgentEvaluationResult, AgentRunRecord } from "@sidon/contracts";

export type Task = { id: string; title: string; description: string; status: "queued"; createdAt: string };
export type WorkspaceTask = { id: string; workspaceId: string; title: string; description: string; status: "queued" | "completed" | "archived"; createdAt: string; updatedAt: string };
export const loginInputSchema = z.object({ email: z.string().trim().email("Enter a valid email address.").max(254), password: z.string().min(12, "Password must contain at least 12 characters.").max(128) });
export const bootstrapInputSchema = z.object({
  displayName: z.string().trim().min(2, "Display name must contain at least 2 characters.").max(120),
  email: z.string().trim().email("Enter a valid email address.").max(254),
  password: z.string().min(12, "Password must contain at least 12 characters.").max(128),
  confirmPassword: z.string().min(12).max(128)
}).refine(value => value.password === value.confirmPassword, { path: ["confirmPassword"], message: "The passwords do not match." });
export const taskInputSchema = z.object({ title: z.string().trim().min(1, "Enter a task title.").max(120, "Task titles must be 120 characters or fewer."), description: z.string().max(2000, "Task context must be 2,000 characters or fewer.") });
export const personalWorkspaceInputSchema = z.object({
  name: z.string().trim().min(2, "Workspace names must contain at least 2 characters.").max(120)
});
export const workspaceInputSchema = z.object({
  workspaceName: z.string().trim().min(2, "Workspace name must contain at least 2 characters.").max(120),
  workspaceSlug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use a lowercase, hyphen-separated workspace slug.").max(64),
  ventureName: z.string().trim().min(2, "Venture name must contain at least 2 characters.").max(120),
  ventureSlug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use a lowercase, hyphen-separated venture slug.").max(64)
});
export const ventureInputSchema = z.object({
  name: z.string().trim().min(2, "Venture name must contain at least 2 characters.").max(120),
  slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use a lowercase, hyphen-separated venture slug.").max(64)
});
export const operationInputSchema = z.object({
  objective: z.string().trim().min(1, "Describe the intended outcome.").max(4000),
  category: z.string().trim().min(1, "Enter an operation category.").max(120),
  priority: z.enum(["low", "normal", "high", "urgent"])
});
export const identityInputSchema = z.object({
  displayName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(128),
  confirmPassword: z.string().min(12).max(128)
}).refine(value => value.password === value.confirmPassword, { path: ["confirmPassword"], message: "The identity passwords do not match." });
export const publicationDecisionSchema = z.object({ reason: z.string().trim().min(3, "Provide a decision reason.").max(500) });
export const publicationRequestSchema = z.object({ reason: z.string().trim().min(3, "Explain why this procedure is ready for publication.").max(500) });
export const credentialResetInputSchema = z.object({
  password: z.string().min(12).max(128),
  confirmPassword: z.string().min(12).max(128),
  reason: z.string().trim().min(3).max(500)
}).refine(value => value.password === value.confirmPassword, { path: ["confirmPassword"], message: "The new passwords do not match." });
export const procedureDraftInputSchema = z.object({
  id: z.string().trim().min(1).max(128),
  version: z.string().trim().min(1).max(64),
  title: z.string().trim().min(1).max(200),
  domain: z.string().trim().min(1).max(120),
  ownerRole: z.string().trim().min(1).max(128),
  trigger: z.string().trim().min(1).max(1000),
  purpose: z.string().trim().min(1).max(2000),
  scope: z.string().trim().min(1).max(2000),
  applicableRiskClasses: z.array(z.enum(["low", "moderate", "high", "critical"])).min(1),
  recoveryPlan: z.string().trim().min(1).max(4000),
  evaluationSuiteRef: z.string().trim().min(1).max(256)
});
export const procedureStepsSchema = z.array(z.object({
  id: z.string().min(1),
  order: z.number().int().positive(),
  title: z.string().min(1),
  instructions: z.string().min(1),
  responsibleRole: z.string().min(1),
  requiredSkillRefs: z.array(z.object({ id: z.string().min(1), version: z.string().min(1) })),
  toolRefs: z.array(z.string()),
  permissionRefs: z.array(z.string()),
  outputContracts: z.array(z.string()),
  evidenceRequired: z.array(z.string())
})).min(1);
export const procedureCriteriaSchema = z.array(z.object({
  id: z.string().min(1),
  description: z.string().min(1),
  mandatory: z.boolean(),
  verificationMethod: z.string().min(1),
  evidenceType: z.string().min(1)
})).min(1);
export type Operation = {
  id: string;
  scope: { organizationId: string; ventureId: string; projectId?: string };
  objective: string;
  category: string;
  priority: "low" | "normal" | "high" | "urgent";
  risk: string | null;
  status: string;
  procedure: { procedureId: string; version: string } | null;
  acceptanceCriteria: Array<{
    id: string;
    description: string;
    mandatory: boolean;
    verificationMethod: "automated" | "independent_agent" | "human" | "external_confirmation";
    evidenceType: string;
  }>;
  inputRefs: string[];
  createdAt: string;
  updatedAt: string;
  version: number;
};
export type AgentAssignment = AgentAssignmentRecord;
export type AgentRun = AgentRunRecord;
export type AgentRunEvent = { id: string; runId: string; assignmentId: string; eventType: string; actorId: string; payload: unknown; occurredAt: string };
export type AgentAssignmentEvent = { id: string; assignmentId: string; eventType: string; actorId: string; payload: unknown; occurredAt: string };
export type OperationHistory = {
  events: Array<{
    id: string;
    eventType: string;
    actorId: string;
    payload: unknown;
    occurredAt: string;
  }>;
  transitions: Array<{
    id: string;
    from: string;
    to: string;
    actorId: string;
    reason: string;
    occurredAt: string;
    versionBefore: number;
    versionAfter: number;
  }>;
};
export type Procedure = { definition: { id: string; version: string; title: string; domain: string; ownerRole: string; createdBy: string; createdAt: string; contentDigest: string; trigger: string; purpose: string; scope: string; exclusions: string[]; preconditions: string[]; applicableRiskClasses: string[]; requiredInputContracts: string[]; steps: Array<{ id: string; order: number; title: string; instructions: string; responsibleRole: string; requiredSkillRefs: Array<{ id: string; version: string }>; toolRefs: string[]; permissionRefs: string[]; outputContracts: string[]; evidenceRequired: string[] }>; acceptanceCriteria: Array<{ id: string; description: string; mandatory: boolean; verificationMethod: string; evidenceType: string }>; exceptionRules: string[]; recoveryPlan: string; evaluationSuiteRef: string }; currentLifecycle: string };
export type PublicationRequest = { id: string; organizationId: string; ventureId: string; procedureId: string; version: string; contentDigest: string; requestDigest: string; requestedBy: string; authorId: string; reviewerId: string; reason: string; requestedAt: string; expiresAt: string; definition: Procedure["definition"] };
export type ProcedureHistory = {
  reviews: Array<{ reviewerId: string; decision: string; checklistPassed: boolean; securityReviewPassed: boolean; reportRef: string; findings: string[]; reviewedAt: string }>;
  lifecycleEvents: Array<{ fromStatus: string | null; toStatus: string; actorId: string; reason: string; occurredAt: string }>;
  publicationEvents: Array<{ requestId: string; status: string; actorId: string; reason: string; payloadDigest: string; occurredAt: string }>;
};
export const defaultProcedureSteps = [{ id: "assess-and-execute", order: 1, title: "Assess and complete the work", instructions: "Describe the exact work, verify prerequisites, execute only authorized actions, and capture evidence.", responsibleRole: "engineering-specialist", requiredSkillRefs: [], toolRefs: [], permissionRefs: [], outputContracts: [], evidenceRequired: ["completion-evidence"] }];
export const defaultProcedureCriteria = [{ id: "outcome-verified", description: "The requested outcome meets the approved scope and is independently verified.", mandatory: true, verificationMethod: "human", evidenceType: "verification-report" }];
export type Health = { status: string; protocolVersion: number; storage: string };
export type ScopeRef = { organizationId: string; ventureId: string };
export type Scope = ScopeRef & { organizationName: string; organizationSlug: string; ventureName: string; ventureSlug: string };
export type ScopeResponse = { scopes: Scope[]; defaultScope: ScopeRef | null };
export type Workspace = { id: string; kind: "personal" | "organization"; name: string; status: "active" | "suspended" | "archived"; role: "owner" | "administrator" | "manager" | "member" | "guest"; createdBy: string; createdAt: string; organizationId: string | null };
export type WorkspaceDiscoveryResponse = { workspaces: Workspace[] };
export type WorkspaceResponse = { organization: { id: string }; venture: { id: string } };
export type Identity = { id: string; displayName: string; email: string; actorType: "founder" | "human"; status: "active" | "suspended"; createdAt: string };
export type AuthStatus = { authenticated: boolean; bootstrapRequired: boolean; identity?: Identity };
export const scopeKey = (scope: ScopeRef | null | undefined) => scope ? `${scope.organizationId}:${scope.ventureId}` : "";


export type AgentProfile = {
  agentId: string;
  profileVersion: number;
  name: string;
  role: string;
  lifecycle: string;
  templateRef?: { id: string; version: string };
  mission?: string;
  responsibilities?: string[];
  scope: { organizationId: string; ventureIds: string[]; projectIds: string[] };
  skills: Array<{ skillId: string; skillVersion: string }>;
  knowledgeCollectionRefs: string[];
  procedureRefs: Array<{ id: string; version: string }>;
  toolRefs: string[];
  permissionGrantRefs: string[];
  learningObjectives: string[];
  budgetPolicyRef?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};
export type Agent = { profile: AgentProfile; currentLifecycle: string; latestEvaluation?: AgentEvaluationResult; hasPlanningModelRoute?: boolean };
export const agentInputSchema = z.object({
  agentId: z.string().trim().min(3, "Enter an agent ID.").max(128).regex(/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/, "Use letters, numbers, dots, underscores, colons or hyphens."),
  name: z.string().trim().min(2, "Enter an agent name.").max(160),
  role: z.string().trim().min(2, "Enter the agent's role.").max(120),
  budgetPolicyRef: z.string().trim().max(128).optional().or(z.literal("")),
  mission: z.string().trim().min(1, "Define the agent's mission.").max(1000),
  responsibilities: z.array(z.string().trim().min(1).max(1000)).min(1, "Define at least one responsibility.").max(100),
  learningObjectives: z.array(z.string().trim().min(1).max(1000)).max(100)
});

export type OllamaStatus = {
  providerType: "ollama";
  connected: true;
  endpoint: string;
  version: string;
  checkedAt: string;
};
export type OllamaModelSummary = {
  providerType: "ollama";
  id: string;
  name: string;
  model: string;
  modifiedAt?: string;
  sizeBytes?: number;
  digest?: string;
  format?: string;
  family?: string;
  families?: string[];
  parameterSize?: string;
  quantizationLevel?: string;
  capabilities: "not-probed";
};

export type NvidiaCredentialStatus = { configured: boolean };
export type NvidiaConnectionTest = {
  connected: boolean;
  provider: "nvidia-nim";
  model: string;
  testedAtUnixSeconds: number;
  probeTokens: number;
};

export type Conversation = {
  id: string;
  scope: ScopeRef;
  target: { type: "central" | "venture" | "department" | "agent"; targetId?: string };
  title: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  lastMessageAt?: string;
  lastMessagePreview?: string;
};
export type ConversationMessage = {
  id: string;
  conversationId: string;
  role: "user" | "assistant" | "agent" | "system";
  content: string;
  authorId: string;
  createdAt: string;
};


export type WorkspaceConversation = {
  id: string;
  workspaceId: string;
  title: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  lastMessageAt?: string;
  lastMessagePreview?: string;
};
