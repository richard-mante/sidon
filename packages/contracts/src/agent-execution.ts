import { z } from "zod";
import { operationAcceptanceCriterionSchema, operationScopeSchema } from "./operations.js";
import { modelTaskSchema } from "./model-hub.js";

export const agentAssignmentStatusSchema = z.enum([
  "proposed", "approved", "ready", "active", "blocked",
  "completed", "failed", "cancelled", "rejected"
]);
export const agentRunStatusSchema = z.enum([
  "queued", "starting", "running", "awaiting_approval",
  "blocked", "verifying", "completed", "failed", "cancelled", "interrupted"
]);
export const agentExecutionLimitsSchema = z.object({
  maxAttempts: z.number().int().min(1).max(20),
  maxDurationSeconds: z.number().int().min(1).max(86_400),
  maxCost: z.object({ amount: z.number().nonnegative(), currency: z.string().trim().length(3) }).strict()
}).strict();

const agentAssignmentFieldsSchema = z.object({
  scope: operationScopeSchema,
  operationId: z.string().uuid(),
  agentId: z.string().trim().min(1).max(128),
  profileVersion: z.number().int().min(1),
  objective: z.string().trim().min(1).max(4000),
  inputRefs: z.array(z.string().trim().min(1).max(512)).max(100).default([]),
  dependsOnAssignmentIds: z.array(z.string().uuid()).max(100).default([]),
  acceptanceCriteria: z.array(operationAcceptanceCriterionSchema).min(1).max(100),
  allowedToolRefs: z.array(z.string().trim().min(1).max(128)).max(100).default([]),
  permissionGrantRefs: z.array(z.string().trim().min(1).max(128)).max(100).default([]),
  budgetPolicyRef: z.string().trim().min(1).max(128).optional(),
  limits: agentExecutionLimitsSchema
}).strict();

export const agentAssignmentCreateCommandSchema = agentAssignmentFieldsSchema.extend({ idempotencyKey: z.string().uuid() }).strict();
export const agentAssignmentRecordSchema = agentAssignmentFieldsSchema.extend({
  id: z.string().uuid(),
  status: agentAssignmentStatusSchema,
  createdBy: z.string().trim().min(1).max(128),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  version: z.number().int().min(1),
  approvedBy: z.string().trim().min(1).max(128).optional(),
  approvedAt: z.string().datetime().optional()
}).strict().superRefine((value, ctx) => {
  if (["approved", "ready", "active", "blocked", "completed", "failed"].includes(value.status) &&
      (!value.approvedBy || !value.approvedAt)) {
    ctx.addIssue({ code: "custom", path: ["approvedBy"], message: "An approved or later assignment requires its recorded founder authorization." });
  }
});

export const agentAssignmentIdCommandSchema = z.object({
  scope: operationScopeSchema, assignmentId: z.string().uuid()
}).strict();
export const agentAssignmentListCommandSchema = z.object({
  scope: operationScopeSchema,
  operationId: z.string().uuid().optional(),
  agentId: z.string().trim().min(1).max(128).optional(),
  limit: z.number().int().min(1).max(100).default(50)
}).strict();
export const agentAssignmentDecisionCommandSchema = z.object({
  scope: operationScopeSchema,
  assignmentId: z.string().uuid(),
  expectedVersion: z.number().int().min(1),
  decision: z.enum(["approve", "reject"]),
  reason: z.string().trim().min(1).max(2000)
}).strict();

export const agentRunCreateCommandSchema = z.object({
  scope: operationScopeSchema,
  assignmentId: z.string().uuid(),
  taskType: modelTaskSchema.default("planning"),
  idempotencyKey: z.string().uuid()
}).strict();
export const agentRunRecordSchema = z.object({
  id: z.string().uuid(),
  scope: operationScopeSchema,
  assignmentId: z.string().uuid(),
  taskType: modelTaskSchema,
  modelProfileId: z.string().trim().min(1).max(128).optional(),
  modelProfileVersion: z.number().int().min(1).optional(),
  attempt: z.number().int().min(1).max(20),
  status: agentRunStatusSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  startedAt: z.string().datetime().optional(),
  finishedAt: z.string().datetime().optional(),
  version: z.number().int().min(1)
}).strict().superRefine((value, ctx) => {
  if (["completed", "failed", "cancelled"].includes(value.status) && !value.finishedAt) {
    ctx.addIssue({ code: "custom", path: ["finishedAt"], message: "A terminal run requires a finish timestamp." });
  }
  if (value.finishedAt && !value.startedAt && value.status !== "cancelled") {
    ctx.addIssue({ code: "custom", path: ["startedAt"], message: "A finished run must have a start timestamp." });
  }
  if ((value.modelProfileId === undefined) !== (value.modelProfileVersion === undefined)) {
    ctx.addIssue({ code: "custom", path: ["modelProfileId"], message: "A run model snapshot requires both profile ID and version." });
  }
});
export const agentRunIdCommandSchema = z.object({
  scope: operationScopeSchema, runId: z.string().uuid()
}).strict();
export const agentRunListCommandSchema = z.object({
  scope: operationScopeSchema,
  assignmentId: z.string().uuid().optional(),
  limit: z.number().int().min(1).max(100).default(50)
}).strict();
export const agentRunTransitionCommandSchema = z.object({
  scope: operationScopeSchema,
  runId: z.string().uuid(),
  expectedVersion: z.number().int().min(1),
  from: agentRunStatusSchema,
  to: agentRunStatusSchema,
  reason: z.string().trim().min(1).max(2000)
}).strict();
export const agentExecutionEventSchema = z.object({
  id: z.string().uuid(),
  scope: operationScopeSchema,
  assignmentId: z.string().uuid(),
  runId: z.string().uuid().optional(),
  eventType: z.string().trim().min(1).max(120),
  actorId: z.string().trim().min(1).max(128),
  payloadDigest: z.string().regex(/^[a-f0-9]{64}$/i).optional(),
  occurredAt: z.string().datetime()
}).strict();

export type AgentAssignmentStatus = z.infer<typeof agentAssignmentStatusSchema>;
export type AgentRunStatus = z.infer<typeof agentRunStatusSchema>;
export type AgentExecutionLimits = z.infer<typeof agentExecutionLimitsSchema>;
export type AgentAssignmentCreateCommand = z.infer<typeof agentAssignmentCreateCommandSchema>;
export type AgentAssignmentDecisionCommand = z.infer<typeof agentAssignmentDecisionCommandSchema>;
export type AgentAssignmentRecord = z.infer<typeof agentAssignmentRecordSchema>;
export type AgentRunCreateCommand = z.infer<typeof agentRunCreateCommandSchema>;
export type AgentRunRecord = z.infer<typeof agentRunRecordSchema>;
export type AgentRunTransitionCommand = z.infer<typeof agentRunTransitionCommandSchema>;
export type AgentExecutionEvent = z.infer<typeof agentExecutionEventSchema>;
