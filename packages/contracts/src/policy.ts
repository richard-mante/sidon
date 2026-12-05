import { z } from "zod";
import { operationRiskSchema, operationScopeSchema } from "./operations.js";

export const actionClassSchema = z.enum(["A", "B", "C", "D", "E"]);
export const policyEnvironmentSchema = z.enum(["local", "development", "preview", "production", "remote"]);
export const permissionSubjectTypeSchema = z.enum(["founder", "human", "agent", "system"]);
export const permissionEffectSchema = z.enum(["allow", "deny"]);

export const permissionGrantSchema = z.object({
  id: z.string().trim().min(1).max(128),
  version: z.number().int().min(1),
  scope: operationScopeSchema,
  subjectType: permissionSubjectTypeSchema,
  subjectId: z.string().trim().min(1).max(128),
  effect: permissionEffectSchema,
  actionTypes: z.array(z.string().trim().min(1).max(160)).min(1).max(200),
  toolRefs: z.array(z.string().trim().min(1).max(128)).max(200),
  riskCeiling: operationRiskSchema,
  environments: z.array(policyEnvironmentSchema).min(1).max(5),
  requiresApproval: z.boolean(),
  issuedBy: z.string().trim().min(1).max(128),
  issuedAt: z.string().datetime(),
  expiresAt: z.string().datetime()
}).strict().superRefine((value, ctx) => {
  if (Date.parse(value.expiresAt) <= Date.parse(value.issuedAt)) {
    ctx.addIssue({ code: "custom", path: ["expiresAt"], message: "Permission grant expiry must follow its issue time." });
  }
});

export const policyActionRequestSchema = z.object({
  operationId: z.string().uuid(),
  scope: operationScopeSchema,
  workflowId: z.string().trim().min(1).max(128).optional(),
  agentRunId: z.string().trim().min(1).max(128).optional(),
  modelCallId: z.string().trim().min(1).max(128).optional(),
  actorType: permissionSubjectTypeSchema,
  actorId: z.string().trim().min(1).max(128),
  actionClass: actionClassSchema,
  actionType: z.string().trim().min(1).max(160),
  toolRef: z.string().trim().min(1).max(128),
  risk: operationRiskSchema,
  environment: policyEnvironmentSchema,
  payloadDigest: z.string().regex(/^[a-f0-9]{64}$/i),
  estimatedCost: z.object({
    amount: z.number().nonnegative(),
    currency: z.string().trim().length(3)
  }).strict(),
  policyVersion: z.string().trim().min(1).max(64),
  requestedAt: z.string().datetime()
}).strict();

export const approvalRequestSchema = z.object({
  id: z.string().uuid(),
  operationId: z.string().uuid(),
  scope: operationScopeSchema,
  requestedBy: z.string().trim().min(1).max(128),
  actionType: z.string().trim().min(1).max(160),
  target: z.string().trim().min(1).max(512),
  payloadDigest: z.string().regex(/^[a-f0-9]{64}$/i),
  expectedSideEffects: z.array(z.string().trim().min(1).max(1000)).max(100),
  estimatedCost: z.object({
    amount: z.number().nonnegative(),
    currency: z.string().trim().length(3)
  }).strict(),
  policyVersion: z.string().trim().min(1).max(64),
  requestedAt: z.string().datetime(),
  expiresAt: z.string().datetime()
}).strict().superRefine((value, ctx) => {
  if (Date.parse(value.expiresAt) <= Date.parse(value.requestedAt)) {
    ctx.addIssue({ code: "custom", path: ["expiresAt"], message: "Approval expiry must follow its request time." });
  }
});

export const approvalDecisionSchema = z.object({
  approvalId: z.string().uuid(),
  decision: z.enum(["approved", "denied", "revoked"]),
  decidedBy: z.string().trim().min(1).max(128),
  decidedAt: z.string().datetime(),
  reason: z.string().trim().min(1).max(2000)
}).strict();

export type ActionClass = z.infer<typeof actionClassSchema>;
export type PolicyEnvironment = z.infer<typeof policyEnvironmentSchema>;
export type PermissionGrant = z.infer<typeof permissionGrantSchema>;
export type PolicyActionRequest = z.infer<typeof policyActionRequestSchema>;
export type ApprovalRequest = z.infer<typeof approvalRequestSchema>;
export type ApprovalDecision = z.infer<typeof approvalDecisionSchema>;
