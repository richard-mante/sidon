import { z } from "zod";

export const skillLifecycleSchema = z.enum([
  "discovered", "draft", "evaluated", "approved", "published", "monitored", "deprecated", "rejected"
]);
export const skillCategorySchema = z.enum(["core", "shared", "specialist", "advanced"]);
export const agentLifecycleSchema = z.enum(["proposed", "evaluating", "active", "suspended", "retired"]);

export const versionRefSchema = z.object({
  id: z.string().trim().min(1).max(128),
  version: z.string().trim().min(1).max(64)
}).strict();

export const skillDefinitionSchema = z.object({
  id: z.string().trim().min(1).max(128),
  version: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().min(1).max(2000),
  domain: z.string().trim().min(1).max(120),
  category: skillCategorySchema,
  lifecycle: skillLifecycleSchema,
  competencies: z.array(z.string().trim().min(1).max(160)).min(1).max(100),
  inputContract: z.string().trim().min(1).max(128),
  outputContract: z.string().trim().min(1).max(128),
  procedureRefs: z.array(versionRefSchema).max(100).default([]),
  toolRefs: z.array(z.string().trim().min(1).max(128)).max(100).default([]),
  dependencyRefs: z.array(versionRefSchema).max(100).default([]),
  restrictions: z.array(z.string().trim().min(1).max(1000)).max(100).default([]),
  evaluationSuiteRef: z.string().trim().min(1).max(256),
  provenance: z.array(z.object({
    source: z.string().trim().min(1).max(2048),
    license: z.string().trim().min(1).max(256),
    retrievedAt: z.string().datetime()
  }).strict()).min(1).max(100),
  contentDigest: z.string().regex(/^[a-f0-9]{64}$/i),
  createdAt: z.string().datetime()
}).strict();

export const agentSkillAssignmentSchema = z.object({
  skillId: z.string().trim().min(1).max(128),
  skillVersion: z.string().trim().min(1).max(64),
  assignedAt: z.string().datetime(),
  assignedBy: z.string().trim().min(1).max(128)
}).strict();

export const agentCapabilityProfileSchema = z.object({
  agentId: z.string().trim().min(1).max(128),
  profileVersion: z.number().int().min(1),
  name: z.string().trim().min(1).max(160),
  role: z.string().trim().min(1).max(120),
  lifecycle: agentLifecycleSchema,
  templateRef: z.object({ id: z.string().trim().min(1).max(128), version: z.string().trim().min(1).max(64) }).strict().optional(),
  mission: z.string().trim().min(1).max(2000).optional(),
  responsibilities: z.array(z.string().trim().min(1).max(500)).max(30).optional(),
  scope: z.object({
    organizationId: z.string().trim().min(1).max(128),
    ventureIds: z.array(z.string().trim().min(1).max(128)).min(1).max(100),
    projectIds: z.array(z.string().trim().min(1).max(128)).max(500).default([])
  }).strict(),
  skills: z.array(agentSkillAssignmentSchema).max(200),
  knowledgeCollectionRefs: z.array(z.string().trim().min(1).max(256)).max(200),
  procedureRefs: z.array(versionRefSchema).max(200),
  toolRefs: z.array(z.string().trim().min(1).max(128)).max(200),
  permissionGrantRefs: z.array(z.string().trim().min(1).max(128)).max(200),
  learningObjectives: z.array(z.string().trim().min(1).max(1000)).max(100),
  budgetPolicyRef: z.string().trim().min(1).max(128).optional(),
  createdBy: z.string().trim().min(1).max(128),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime()
}).strict();

export const agentEvaluationCheckSchema = z.object({
  id: z.string().trim().min(1).max(128),
  label: z.string().trim().min(1).max(160),
  passed: z.boolean(),
  blocking: z.boolean(),
  detail: z.string().trim().min(1).max(1000)
}).strict();

export const agentEvaluationResultSchema = z.object({
  id: z.string().uuid(),
  agentId: z.string().trim().min(1).max(128),
  profileVersion: z.number().int().min(1),
  suiteRef: z.string().trim().min(1).max(256),
  passed: z.boolean(),
  checks: z.array(agentEvaluationCheckSchema).min(1).max(100),
  evaluatedAt: z.string().datetime(),
  evaluatorId: z.string().trim().min(1).max(128),
  reportRef: z.string().trim().min(1).max(512),
  limitations: z.array(z.string().trim().min(1).max(1000)).max(100)
}).strict().superRefine((value, ctx) => {
  const expected = value.checks.filter(check => check.blocking).every(check => check.passed);
  if (value.passed !== expected) {
    ctx.addIssue({ code: "custom", path: ["passed"], message: "Agent evaluation outcome must match its blocking checks." });
  }
});

export const skillEvaluationResultSchema = z.object({
  skillId: z.string().trim().min(1).max(128),
  skillVersion: z.string().trim().min(1).max(64),
  suiteRef: z.string().trim().min(1).max(256),
  baselineVersion: z.string().trim().min(1).max(64).optional(),
  sampleSize: z.number().int().min(1),
  passed: z.boolean(),
  evaluatedAt: z.string().datetime(),
  evaluatorId: z.string().trim().min(1).max(128),
  reportRef: z.string().trim().min(1).max(512),
  limitations: z.array(z.string().trim().min(1).max(1000)).max(100)
}).strict();

export type SkillLifecycle = z.infer<typeof skillLifecycleSchema>;
export type SkillCategory = z.infer<typeof skillCategorySchema>;
export type AgentLifecycle = z.infer<typeof agentLifecycleSchema>;
export type SkillDefinition = z.infer<typeof skillDefinitionSchema>;
export type AgentCapabilityProfile = z.infer<typeof agentCapabilityProfileSchema>;
export type AgentEvaluationCheck = z.infer<typeof agentEvaluationCheckSchema>;
export type AgentEvaluationResult = z.infer<typeof agentEvaluationResultSchema>;
export type SkillEvaluationResult = z.infer<typeof skillEvaluationResultSchema>;


export const agentListCommandSchema = z.object({
  scope: z.object({ organizationId: z.string().trim().min(1).max(128), ventureId: z.string().trim().min(1).max(128) }).strict(),
  limit: z.number().int().min(1).max(100).default(50)
}).strict();

export const agentGetCommandSchema = z.object({
  scope: z.object({ organizationId: z.string().trim().min(1).max(128), ventureId: z.string().trim().min(1).max(128) }).strict(),
  agentId: z.string().trim().min(1).max(128),
  profileVersion: z.number().int().min(1).optional()
}).strict();


export const agentCreateCommandSchema = z.object({
  scope: z.object({
    organizationId: z.string().trim().min(1).max(128),
    ventureId: z.string().trim().min(1).max(128),
    projectIds: z.array(z.string().trim().min(1).max(128)).max(500).default([])
      .refine(values => new Set(values).size === values.length, "Project scope references must be unique.")
  }).strict(),
  agentId: z.string().trim().min(1).max(128).regex(/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/),
  name: z.string().trim().min(1).max(160),
  role: z.string().trim().min(1).max(120),
  skills: z.array(z.object({
    skillId: z.string().trim().min(1).max(128),
    skillVersion: z.string().trim().min(1).max(64)
  }).strict()).max(200).default([]),
  knowledgeCollectionRefs: z.array(z.string().trim().min(1).max(256)).max(200).default([]),
  procedureRefs: z.array(versionRefSchema).max(200).default([]),
  toolRefs: z.array(z.string().trim().min(1).max(128)).max(200).default([]),
  permissionGrantRefs: z.array(z.string().trim().min(1).max(128)).max(200).default([]),
  learningObjectives: z.array(z.string().trim().min(1).max(1000)).max(100).default([]),
  budgetPolicyRef: z.string().trim().min(1).max(128).nullish(),
  templateRef: z.object({ id: z.string().trim().min(1).max(128), version: z.string().trim().min(1).max(64) }).strict().nullish(),
  mission: z.string().trim().min(1).max(2000).nullish(),
  responsibilities: z.array(z.string().trim().min(1).max(500)).max(30).nullish(),
  enableRepositoryRead: z.boolean().default(false)
}).strict();
