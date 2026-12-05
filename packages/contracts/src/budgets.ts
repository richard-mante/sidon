import { z } from "zod";
export const budgetScopeTypeSchema = z.enum(["organization", "venture", "workflow", "agent_run", "model_call"]);
export const budgetLimitSchema = z.object({
  id: z.string().trim().min(1).max(128),
  version: z.number().int().min(1),
  scope: z.object({
    organizationId: z.string().trim().min(1).max(128),
    ventureId: z.string().trim().min(1).max(128).optional()
  }).strict(),
  scopeType: budgetScopeTypeSchema,
  scopeId: z.string().trim().min(1).max(128),
  workflowId: z.string().trim().min(1).max(128).optional(),
  agentRunId: z.string().trim().min(1).max(128).optional(),
  modelCallId: z.string().trim().min(1).max(128).optional(),
  amount: z.number().positive(),
  currency: z.string().trim().length(3),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  createdBy: z.string().trim().min(1).max(128),
  createdAt: z.string().datetime()
}).strict().superRefine((value, ctx) => {
  if (Date.parse(value.endsAt) <= Date.parse(value.startsAt)) {
    ctx.addIssue({ code: "custom", path: ["endsAt"], message: "Budget period end must follow its start." });
  }
  const expected = value.scopeType === "organization" ? value.scope.organizationId
    : value.scopeType === "venture" ? value.scope.ventureId
    : value.scopeType === "workflow" ? value.workflowId
    : value.scopeType === "agent_run" ? value.agentRunId
    : value.modelCallId;
  if (value.scopeType === "organization" && value.scope.ventureId) {
    ctx.addIssue({ code: "custom", path: ["scope", "ventureId"], message: "Organization budgets must not be tied to one venture." });
  }
  if (value.scopeType !== "organization" && !value.scope.ventureId) {
    ctx.addIssue({ code: "custom", path: ["scope", "ventureId"], message: "This budget scope requires a venture ID." });
  }
  if (value.scopeType !== "workflow" && value.workflowId) ctx.addIssue({ code: "custom", path: ["workflowId"], message: "Workflow ID is only valid for workflow budgets." });
  if (value.scopeType !== "agent_run" && value.agentRunId) ctx.addIssue({ code: "custom", path: ["agentRunId"], message: "Agent run ID is only valid for agent-run budgets." });
  if (value.scopeType !== "model_call" && value.modelCallId) ctx.addIssue({ code: "custom", path: ["modelCallId"], message: "Model call ID is only valid for model-call budgets." });
  if (value.scopeId !== expected) {
    ctx.addIssue({ code: "custom", path: ["scopeId"], message: "Budget scope ID must match its declared scope." });
  }
});

export const emergencyControlSchema = z.object({
  organizationId: z.string().trim().min(1).max(128),
  ventureId: z.string().trim().min(1).max(128).optional(),
  state: z.enum(["stopped", "resumed"]),
  actorId: z.string().trim().min(1).max(128),
  reason: z.string().trim().min(1).max(2000),
  occurredAt: z.string().datetime()
}).strict();

export type BudgetScopeType = z.infer<typeof budgetScopeTypeSchema>;
export type BudgetLimit = z.infer<typeof budgetLimitSchema>;
export type EmergencyControlEvent = z.infer<typeof emergencyControlSchema>;
