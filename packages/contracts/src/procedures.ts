import { z } from "zod";
import { operationAcceptanceCriterionSchema, operationRiskSchema } from "./operations.js";
import { principalScopeSchema } from "./organization.js";

export const procedureLifecycleSchema = z.enum([
  "proposed", "draft", "reviewed", "approved", "published", "monitored", "deprecated", "retired", "rejected"
]);

export const procedureStepSchema = z.object({
  id: z.string().trim().min(1).max(128),
  order: z.number().int().min(1),
  title: z.string().trim().min(1).max(200),
  instructions: z.string().trim().min(1).max(4000),
  responsibleRole: z.string().trim().min(1).max(128),
  requiredSkillRefs: z.array(z.object({
    id: z.string().trim().min(1).max(128),
    version: z.string().trim().min(1).max(64)
  }).strict()).max(50).default([]),
  toolRefs: z.array(z.string().trim().min(1).max(128)).max(50).default([]),
  permissionRefs: z.array(z.string().trim().min(1).max(128)).max(50),
  outputContracts: z.array(z.string().trim().min(1).max(128)).max(50).default([]),
  evidenceRequired: z.array(z.string().trim().min(1).max(128)).max(50).default([])
}).strict();

const procedureDefinitionBaseSchema = z.object({
  organizationId: z.string().trim().min(1).max(128),
  id: z.string().trim().min(1).max(128),
  version: z.string().trim().min(1).max(64),
  title: z.string().trim().min(1).max(200),
  domain: z.string().trim().min(1).max(120),
  ownerRole: z.string().trim().min(1).max(128),
  lifecycle: procedureLifecycleSchema,
  trigger: z.string().trim().min(1).max(1000),
  purpose: z.string().trim().min(1).max(2000),
  scope: z.string().trim().min(1).max(2000),
  exclusions: z.array(z.string().trim().min(1).max(1000)).max(100),
  applicableRiskClasses: z.array(operationRiskSchema).min(1).max(4),
  requiredInputContracts: z.array(z.string().trim().min(1).max(128)).max(100),
  preconditions: z.array(z.string().trim().min(1).max(1000)).max(100),
  steps: z.array(procedureStepSchema).min(1).max(200),
  acceptanceCriteria: z.array(operationAcceptanceCriterionSchema).min(1).max(100),
  exceptionRules: z.array(z.string().trim().min(1).max(1000)).max(100),
  recoveryPlan: z.string().trim().min(1).max(4000),
  evaluationSuiteRef: z.string().trim().min(1).max(256),
  createdBy: z.string().trim().min(1).max(128),
  createdAt: z.string().datetime(),
  contentDigest: z.string().regex(/^[a-f0-9]{64}$/i)
}).strict();

export const procedureDefinitionSchema = procedureDefinitionBaseSchema.superRefine((value, ctx) => {
  const ids = new Set<string>();
  const orders = new Set<number>();
  for (const step of value.steps) {
    if (ids.has(step.id)) ctx.addIssue({ code: "custom", path: ["steps"], message: "Procedure step IDs must be unique." });
    if (orders.has(step.order)) ctx.addIssue({ code: "custom", path: ["steps"], message: "Procedure step order values must be unique." });
    ids.add(step.id);
    orders.add(step.order);
  }
});

export const procedureReviewSchema = z.object({
  organizationId: z.string().trim().min(1).max(128),
  procedureId: z.string().trim().min(1).max(128),
  version: z.string().trim().min(1).max(64),
  reviewerId: z.string().trim().min(1).max(128),
  decision: z.enum(["approved", "changes_requested", "rejected"]),
  checklistPassed: z.boolean(),
  securityReviewPassed: z.boolean(),
  reportRef: z.string().trim().min(1).max(512),
  findings: z.array(z.string().trim().min(1).max(1000)).max(100),
  reviewedAt: z.string().datetime()
}).strict();

export type ProcedureLifecycle = z.infer<typeof procedureLifecycleSchema>;
export type ProcedureDefinition = z.infer<typeof procedureDefinitionSchema>;
export type ProcedureReview = z.infer<typeof procedureReviewSchema>;

export const procedureCreateCommandSchema = z.object({
  scope: principalScopeSchema,
  definition: procedureDefinitionBaseSchema.omit({
    organizationId: true,
    lifecycle: true,
    createdBy: true,
    createdAt: true,
    contentDigest: true
  }).strict()
}).strict();

export const procedureListCommandSchema = z.object({
  scope: principalScopeSchema,
  limit: z.number().int().min(1).max(100).default(50)
}).strict();

export const procedureIdCommandSchema = z.object({
  scope: principalScopeSchema,
  procedureId: z.string().trim().min(1).max(128),
  version: z.string().trim().min(1).max(64)
}).strict();

export const procedureReviewCommandSchema = z.object({
  scope: principalScopeSchema,
  procedureId: z.string().trim().min(1).max(128),
  version: z.string().trim().min(1).max(64),
  decision: z.enum(["approved", "changes_requested", "rejected"]),
  checklistPassed: z.boolean(),
  securityReviewPassed: z.boolean(),
  reportRef: z.string().trim().min(1).max(512),
  findings: z.array(z.string().trim().min(1).max(1000)).max(100)
}).strict();

export const procedureLifecycleCommandSchema = z.object({
  scope: principalScopeSchema,
  procedureId: z.string().trim().min(1).max(128),
  version: z.string().trim().min(1).max(64),
  target: procedureLifecycleSchema,
  reason: z.string().trim().min(1).max(1000)
}).strict();



export const procedurePublicationRequestCommandSchema = z.object({
  scope: principalScopeSchema,
  procedureId: z.string().trim().min(1).max(128),
  version: z.string().trim().min(1).max(64),
  reason: z.string().trim().min(3).max(1000)
}).strict();

export const procedurePublicationDecisionCommandSchema = z.object({
  scope: principalScopeSchema,
  requestId: z.string().uuid(),
  decision: z.enum(["approved", "rejected"]),
  reason: z.string().trim().min(3).max(1000)
}).strict();

export const procedurePublicationRequestsListCommandSchema = z.object({
  scope: principalScopeSchema
}).strict();
