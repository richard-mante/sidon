import { z } from "zod";

export const operationRiskSchema = z.enum(["low", "moderate", "high", "critical"]);
export const operationPrioritySchema = z.enum(["low", "normal", "high", "urgent"]);
export const operationStatusSchema = z.enum([
  "received", "classified", "assessing", "needs_clarification", "planning",
  "awaiting_approval", "ready", "running", "verifying", "under_review",
  "completed", "partially_completed", "blocked", "rejected", "failed",
  "cancelled", "suspended", "escalated"
]);
export const operationDecisionSchema = z.enum([
  "accepted", "rejected", "held", "correction_required", "partially_accepted", "escalated"
]);

export const operationScopeSchema = z.object({
  organizationId: z.string().trim().min(1).max(128),
  ventureId: z.string().trim().min(1).max(128),
  projectId: z.string().trim().min(1).max(128).optional()
}).strict();

export const operationIntakeSchema = z.object({
  scope: operationScopeSchema,
  objective: z.string().trim().min(1).max(4000),
  category: z.string().trim().min(1).max(120),
  priority: operationPrioritySchema.default("normal"),
  source: z.enum(["founder", "human", "agent", "schedule", "integration", "system"]).default("founder"),
  inputRefs: z.array(z.string().min(1).max(512)).max(100).default([]),
  requestedBy: z.string().trim().min(1).max(128),
  idempotencyKey: z.string().uuid().optional()
}).strict();

export const operationAcceptanceCriterionSchema = z.object({
  id: z.string().trim().min(1).max(128),
  description: z.string().trim().min(1).max(1000),
  mandatory: z.boolean().default(true),
  verificationMethod: z.enum(["automated", "independent_agent", "human", "external_confirmation"]),
  evidenceType: z.string().trim().min(1).max(120)
}).strict();

export const operationProcedureRefSchema = z.object({
  procedureId: z.string().trim().min(1).max(128),
  version: z.string().trim().min(1).max(64)
}).strict();

export const operationRecordSchema = z.object({
  id: z.string().uuid(),
  scope: operationScopeSchema,
  parentOperationId: z.string().uuid().optional(),
  correlationId: z.string().uuid(),
  objective: z.string().trim().min(1).max(4000),
  category: z.string().trim().min(1).max(120),
  priority: operationPrioritySchema,
  risk: operationRiskSchema,
  status: operationStatusSchema,
  statusReason: z.string().max(2000).optional(),
  procedure: operationProcedureRefSchema,
  acceptanceCriteria: z.array(operationAcceptanceCriterionSchema).min(1).max(100),
  inputRefs: z.array(z.string().min(1).max(512)).max(100),
  createdBy: z.string().trim().min(1).max(128),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  version: z.number().int().min(1)
}).strict();

export const operationClassificationSchema = z.object({
  operationId: z.string().uuid(),
  expectedVersion: z.number().int().min(1),
  risk: operationRiskSchema,
  procedure: operationProcedureRefSchema,
  acceptanceCriteria: z.array(operationAcceptanceCriterionSchema).min(1).max(100),
  actorId: z.string().trim().min(1).max(128),
  reason: z.string().trim().min(1).max(2000),
  occurredAt: z.string().datetime()
}).strict();

export const operationTransitionSchema = z.object({
  operationId: z.string().uuid(),
  expectedVersion: z.number().int().min(1),
  from: operationStatusSchema,
  to: operationStatusSchema,
  actorId: z.string().trim().min(1).max(128),
  reason: z.string().trim().min(1).max(2000),
  occurredAt: z.string().datetime()
}).strict();

export const operationCreateCommandSchema = operationIntakeSchema.omit({
  source: true,
  requestedBy: true
}).strict();

export const operationListCommandSchema = z.object({
  scope: operationScopeSchema.optional(),
  limit: z.number().int().min(1).max(100).default(50)
}).strict();

export const operationIdCommandSchema = z.object({
  operationId: z.string().uuid()
}).strict();

export const operationClassificationCommandSchema = operationClassificationSchema.omit({
  actorId: true,
  occurredAt: true
}).strict();

export const operationTransitionCommandSchema = operationTransitionSchema.omit({
  actorId: true,
  occurredAt: true
}).strict();

export const operationApprovalSchema = z.object({
  id: z.string().uuid(),
  operationId: z.string().uuid(),
  actionType: z.string().trim().min(1).max(120),
  payloadDigest: z.string().regex(/^[a-f0-9]{64}$/i),
  requestedBy: z.string().trim().min(1).max(128),
  requestedAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
  decision: z.enum(["pending", "approved", "denied", "expired", "revoked"]),
  decidedBy: z.string().trim().min(1).max(128).optional(),
  decidedAt: z.string().datetime().optional()
}).strict().superRefine((value, ctx) => {
  if (Date.parse(value.expiresAt) <= Date.parse(value.requestedAt)) {
    ctx.addIssue({ code: "custom", path: ["expiresAt"], message: "Approval expiry must follow its request time." });
  }
  if (value.decision === "approved" || value.decision === "denied") {
    if (!value.decidedBy || !value.decidedAt) {
      ctx.addIssue({ code: "custom", path: ["decidedBy"], message: "A decided approval requires decision actor and timestamp." });
    }
  }
});

export const operationEvidenceRefSchema = z.object({
  id: z.string().trim().min(1).max(128),
  kind: z.enum(["input", "artifact", "test_result", "approval", "external_receipt", "review", "log"]),
  uri: z.string().trim().min(1).max(2048),
  digest: z.string().regex(/^[a-f0-9]{64}$/i).optional(),
  capturedAt: z.string().datetime(),
  source: z.string().trim().min(1).max(256)
}).strict();

export type OperationRisk = z.infer<typeof operationRiskSchema>;
export type OperationStatus = z.infer<typeof operationStatusSchema>;
export type OperationIntake = z.infer<typeof operationIntakeSchema>;
export type OperationRecord = z.infer<typeof operationRecordSchema>;
export type OperationTransition = z.infer<typeof operationTransitionSchema>;
export type OperationClassification = z.infer<typeof operationClassificationSchema>;
export type OperationApproval = z.infer<typeof operationApprovalSchema>;
export type OperationEvidenceRef = z.infer<typeof operationEvidenceRefSchema>;
