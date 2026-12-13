import { z } from "zod";
import { principalScopeSchema } from "./organization.js";

export const MAX_KNOWLEDGE_DOCUMENT_CHARS = 8_000;

const metadataText = (maximum: number) => z.string().trim().min(1).max(maximum)
  .refine(value => !/[\u0000-\u001f\u007f]/u.test(value), "Metadata must not contain control characters.");
const documentText = z.string().min(1).max(MAX_KNOWLEDGE_DOCUMENT_CHARS)
  .refine(value => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value), "Document text contains unsupported control characters.");

export const knowledgeSourceTypeSchema = z.enum([
  "book",
  "paper",
  "article",
  "documentation",
  "repository",
  "course",
  "video",
  "meeting_note",
  "internal_artifact",
  "other"
]);

export const knowledgeSourceOriginSchema = z.enum(["external", "internal"]);
export const knowledgeDocumentMediaTypeSchema = z.enum(["text/markdown", "text/plain"]);

export const knowledgeSourceInputSchema = z.object({
  title: metadataText(200),
  type: knowledgeSourceTypeSchema,
  origin: knowledgeSourceOriginSchema,
  owner: metadataText(200).optional(),
  license: metadataText(160),
  usageConstraints: metadataText(2000),
  originalUri: z.string().url().max(2048).optional(),
  acquiredAt: z.string().datetime()
}).strict();

export const knowledgeDocumentInputSchema = z.object({
  title: metadataText(200),
  mediaType: knowledgeDocumentMediaTypeSchema
}).strict();

export const knowledgeSourceRecordSchema = knowledgeSourceInputSchema.extend({
  id: z.string().uuid(),
  scope: principalScopeSchema,
  createdBy: z.string().trim().min(1).max(128),
  createdAt: z.string().datetime(),
  documentCount: z.number().int().nonnegative()
}).strict();

export const knowledgeDocumentRecordSchema = knowledgeDocumentInputSchema.extend({
  id: z.string().uuid(),
  sourceId: z.string().uuid(),
  scope: principalScopeSchema,
  contentDigest: z.string().regex(/^[a-f0-9]{64}$/),
  characterCount: z.number().int().positive().max(MAX_KNOWLEDGE_DOCUMENT_CHARS),
  chunkCount: z.number().int().positive(),
  createdBy: z.string().trim().min(1).max(128),
  createdAt: z.string().datetime()
}).strict();

export const knowledgeChunkRecordSchema = z.object({
  id: z.string().uuid(),
  documentId: z.string().uuid(),
  ordinal: z.number().int().nonnegative(),
  content: z.string().min(1).max(1800),
  startOffset: z.number().int().nonnegative(),
  endOffset: z.number().int().positive(),
  contentDigest: z.string().regex(/^[a-f0-9]{64}$/),
  createdAt: z.string().datetime()
}).strict().superRefine((chunk, ctx) => {
  if (chunk.endOffset <= chunk.startOffset) {
    ctx.addIssue({ code: "custom", path: ["endOffset"], message: "Chunk end offset must be after its start offset." });
  }
  if (chunk.content.length !== chunk.endOffset - chunk.startOffset) {
    ctx.addIssue({ code: "custom", path: ["content"], message: "Chunk content length must match its source offsets." });
  }
});

export const knowledgeDocumentCreateCommandSchema = z.object({
  scope: principalScopeSchema,
  source: knowledgeSourceInputSchema,
  document: knowledgeDocumentInputSchema,
  content: documentText,
  idempotencyKey: z.string().uuid()
}).strict();

export const knowledgeSourcesListCommandSchema = z.object({
  scope: principalScopeSchema,
  limit: z.number().int().min(1).max(100).default(50)
}).strict();

export const knowledgeDocumentsListCommandSchema = z.object({
  scope: principalScopeSchema,
  limit: z.number().int().min(1).max(100).default(50)
}).strict();

export const knowledgeDocumentSummarySchema = z.object({
  id: z.string().uuid(),
  sourceId: z.string().uuid(),
  scope: principalScopeSchema,
  title: z.string().min(1).max(200),
  mediaType: knowledgeDocumentMediaTypeSchema,
  characterCount: z.number().int().positive().max(MAX_KNOWLEDGE_DOCUMENT_CHARS),
  chunkCount: z.number().int().positive(),
  createdAt: z.string().datetime(),
  sourceTitle: z.string().min(1).max(200),
  sourceType: knowledgeSourceTypeSchema,
  sourceOrigin: knowledgeSourceOriginSchema,
  sourceOwner: z.string().min(1).max(200).optional(),
  sourceLicense: z.string().min(1).max(160),
  sourceUsageConstraints: z.string().min(1).max(2000),
  sourceOriginalUri: z.string().url().max(2048).optional()
}).strict();

export const knowledgeDocumentIdCommandSchema = z.object({
  documentId: z.string().uuid()
}).strict();

export const knowledgeDocumentCreateResultSchema = z.object({
  source: knowledgeSourceRecordSchema,
  document: knowledgeDocumentRecordSchema,
  chunks: z.array(knowledgeChunkRecordSchema).min(1),
  replayed: z.boolean()
}).strict();

export const knowledgeDocumentDetailSchema = z.object({
  source: knowledgeSourceRecordSchema,
  document: knowledgeDocumentRecordSchema,
  chunks: z.array(knowledgeChunkRecordSchema).min(1)
}).strict();

export type KnowledgeSourceInput = z.infer<typeof knowledgeSourceInputSchema>;
export type KnowledgeSourceRecord = z.infer<typeof knowledgeSourceRecordSchema>;
export type KnowledgeDocumentRecord = z.infer<typeof knowledgeDocumentRecordSchema>;
export type KnowledgeDocumentSummaryRecord = z.infer<typeof knowledgeDocumentSummarySchema>;
export type KnowledgeChunkRecord = z.infer<typeof knowledgeChunkRecordSchema>;
export type KnowledgeDocumentCreateCommand = z.infer<typeof knowledgeDocumentCreateCommandSchema>;


export const knowledgeSearchCommandSchema = z.object({
  scope: principalScopeSchema,
  query: z.string().trim().min(1).max(200)
    .refine(value => /[\p{L}\p{N}]/u.test(value), "Search query must contain at least one letter or number.")
    .refine(value => (value.match(/[\p{L}\p{N}]+/gu)?.length ?? 0) <= 12, "Search query may contain at most 12 terms."),
  limit: z.number().int().min(1).max(50).default(20)
}).strict();

export const knowledgeSearchResultSchema = z.object({
  sourceId: z.string().uuid(),
  documentId: z.string().uuid(),
  chunkId: z.string().uuid(),
  sourceTitle: z.string().min(1).max(200),
  documentTitle: z.string().min(1).max(200),
  sourceType: knowledgeSourceTypeSchema,
  mediaType: knowledgeDocumentMediaTypeSchema,
  chunkOrdinal: z.number().int().nonnegative(),
  snippet: z.string().min(1).max(2400),
  startOffset: z.number().int().nonnegative(),
  endOffset: z.number().int().positive(),
  relevance: z.number(),
  createdAt: z.string().datetime()
}).strict();

export const knowledgeSearchResultListSchema = z.object({
  results: z.array(knowledgeSearchResultSchema).max(50)
}).strict();

export type KnowledgeSearchCommand = z.infer<typeof knowledgeSearchCommandSchema>;
export type KnowledgeSearchResult = z.infer<typeof knowledgeSearchResultSchema>;


export const knowledgeEntityTypeSchema = z.enum([
  "person", "organization", "venture", "project", "concept", "technology", "agent", "skill", "document", "other"
]);

export const knowledgeEntityCreateCommandSchema = z.object({
  scope: principalScopeSchema,
  entityType: knowledgeEntityTypeSchema,
  canonicalName: metadataText(200),
  description: z.string().trim().max(1000).refine(value => !/[\u0000-\u001f\u007f]/u.test(value), "Description contains unsupported control characters.").default("")
}).strict();

export const knowledgeEntitiesListCommandSchema = z.object({
  scope: principalScopeSchema,
  limit: z.number().int().min(1).max(100).default(50)
}).strict();

export const knowledgeEntityRecordSchema = z.object({
  id: z.string().uuid(),
  scope: principalScopeSchema,
  entityType: knowledgeEntityTypeSchema,
  canonicalName: z.string().min(1).max(200),
  normalizedName: z.string().min(1).max(200),
  description: z.string().max(1000),
  createdBy: z.string().min(1).max(128),
  createdAt: z.string().datetime()
}).strict();

const knowledgeEvidenceInputSchema = z.object({
  documentId: z.string().uuid(),
  chunkId: z.string().uuid(),
  startOffset: z.number().int().nonnegative(),
  endOffset: z.number().int().positive(),
  excerpt: z.string().min(1).max(500)
}).strict().superRefine((evidence, ctx) => {
  if (evidence.endOffset <= evidence.startOffset) {
    ctx.addIssue({ code: "custom", path: ["endOffset"], message: "Evidence end offset must be after its start offset." });
  }
  if (evidence.endOffset - evidence.startOffset !== evidence.excerpt.length) {
    ctx.addIssue({ code: "custom", path: ["excerpt"], message: "Evidence excerpt length must match its source offsets." });
  }
});

export const knowledgeClaimCreateCommandSchema = z.object({
  scope: principalScopeSchema,
  subjectEntityId: z.string().uuid(),
  predicate: metadataText(120),
  object: z.discriminatedUnion("type", [
    z.object({ type: z.literal("entity"), entityId: z.string().uuid() }).strict(),
    z.object({ type: z.literal("text"), text: metadataText(500) }).strict()
  ]),
  evidence: z.array(knowledgeEvidenceInputSchema).min(1).max(20),
  idempotencyKey: z.string().uuid()
}).strict();

export const knowledgeClaimReviewCommandSchema = z.object({
  scope: principalScopeSchema,
  claimId: z.string().uuid(),
  decision: z.enum(["accepted", "rejected"]),
  rationale: metadataText(1000)
}).strict();

export const knowledgeClaimsListCommandSchema = z.object({
  scope: principalScopeSchema,
  limit: z.number().int().min(1).max(100).default(50)
}).strict();

export const knowledgeEvidenceRecordSchema = z.object({
  id: z.string().uuid(),
  sourceId: z.string().uuid(),
  documentId: z.string().uuid(),
  chunkId: z.string().uuid(),
  sourceTitle: z.string().min(1).max(200),
  documentTitle: z.string().min(1).max(200),
  sourceType: knowledgeSourceTypeSchema,
  sourceOrigin: knowledgeSourceOriginSchema,
  sourceOwner: z.string().min(1).max(200).optional(),
  sourceLicense: z.string().min(1).max(160),
  sourceUsageConstraints: z.string().min(1).max(2000),
  sourceOriginalUri: z.string().url().max(2048).optional(),
  mediaType: knowledgeDocumentMediaTypeSchema,
  startOffset: z.number().int().nonnegative(),
  endOffset: z.number().int().positive(),
  excerpt: z.string().min(1).max(500),
  createdAt: z.string().datetime()
}).strict();

export const knowledgeClaimReviewRecordSchema = z.object({
  id: z.string().uuid(),
  decision: z.enum(["accepted", "rejected"]),
  rationale: z.string().min(1).max(1000),
  reviewedBy: z.string().min(1).max(128),
  createdAt: z.string().datetime()
}).strict();

export const knowledgeClaimRecordSchema = z.object({
  id: z.string().uuid(),
  scope: principalScopeSchema,
  subjectEntityId: z.string().uuid(),
  predicate: z.string().min(1).max(120),
  objectEntityId: z.string().uuid().optional(),
  objectText: z.string().min(1).max(500).optional(),
  status: z.enum(["proposed", "accepted", "rejected"]),
  evidenceCount: z.number().int().positive(),
  evidence: z.array(knowledgeEvidenceRecordSchema).min(1).max(20),
  reviews: z.array(knowledgeClaimReviewRecordSchema).max(100),
  createdBy: z.string().min(1).max(128),
  createdAt: z.string().datetime(),
  reviewedBy: z.string().min(1).max(128).optional(),
  reviewedAt: z.string().datetime().optional(),
  reviewRationale: z.string().max(1000).optional()
}).strict().superRefine((claim, ctx) => {
  if (Boolean(claim.objectEntityId) === Boolean(claim.objectText)) {
    ctx.addIssue({ code: "custom", path: ["objectEntityId"], message: "A claim must have exactly one entity or text object." });
  }
});

export const knowledgeGraphQueryCommandSchema = z.object({
  scope: principalScopeSchema,
  limit: z.number().int().min(1).max(100).default(50)
}).strict();

export const knowledgeGraphNodeSchema = z.object({
  id: z.string().uuid(),
  entityType: knowledgeEntityTypeSchema,
  canonicalName: z.string().min(1).max(200),
  description: z.string().max(1000)
}).strict();

export const knowledgeGraphEdgeSchema = z.object({
  id: z.string().uuid(),
  sourceEntityId: z.string().uuid(),
  targetEntityId: z.string().uuid(),
  predicate: z.string().min(1).max(120),
  evidenceCount: z.number().int().positive(),
  reviewedAt: z.string().datetime()
}).strict();

export const knowledgeGraphResultSchema = z.object({
  nodes: z.array(knowledgeGraphNodeSchema).max(200),
  edges: z.array(knowledgeGraphEdgeSchema).max(100)
}).strict();


export const workspaceKnowledgeEntityCreateCommandSchema = z.object({
  workspaceId: z.string().trim().min(1).max(128),
  entityType: knowledgeEntityTypeSchema,
  canonicalName: metadataText(200),
  description: z.string().trim().max(1000).refine(value => !/[\\u0000-\\u001f\\u007f]/u.test(value), "Description contains unsupported control characters.").default("")
}).strict();

export const workspaceKnowledgeEntityListCommandSchema = z.object({
  workspaceId: z.string().trim().min(1).max(128),
  limit: z.number().int().min(1).max(100).default(50)
}).strict();

export const workspaceKnowledgeEntityRecordSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().trim().min(1).max(128),
  entityType: knowledgeEntityTypeSchema,
  canonicalName: z.string().min(1).max(200),
  normalizedName: z.string().min(1).max(200),
  description: z.string().max(1000),
  createdBy: z.string().min(1).max(128),
  createdAt: z.string().datetime()
}).strict();

export const workspaceKnowledgeClaimCreateCommandSchema = z.object({
  workspaceId: z.string().trim().min(1).max(128),
  subjectEntityId: z.string().uuid(),
  predicate: metadataText(120),
  object: z.discriminatedUnion("type", [
    z.object({ type: z.literal("entity"), entityId: z.string().uuid() }).strict(),
    z.object({ type: z.literal("text"), text: metadataText(500) }).strict()
  ]),
  evidence: z.array(knowledgeEvidenceInputSchema).min(1).max(20),
  idempotencyKey: z.string().uuid()
}).strict();

export const workspaceKnowledgeClaimReviewCommandSchema = z.object({
  workspaceId: z.string().trim().min(1).max(128),
  claimId: z.string().uuid(),
  decision: z.enum(["accepted", "rejected"]),
  rationale: metadataText(1000)
}).strict();

export const workspaceKnowledgeClaimListCommandSchema = z.object({
  workspaceId: z.string().trim().min(1).max(128),
  limit: z.number().int().min(1).max(100).default(50)
}).strict();

export const workspaceKnowledgeGraphQueryCommandSchema = z.object({
  workspaceId: z.string().trim().min(1).max(128),
  limit: z.number().int().min(1).max(100).default(50)
}).strict();

export const workspaceKnowledgeClaimRecordSchema = knowledgeClaimRecordSchema.omit({ scope: true }).extend({
  workspaceId: z.string().trim().min(1).max(128)
}).strict();

export type WorkspaceKnowledgeEntityRecord = z.infer<typeof workspaceKnowledgeEntityRecordSchema>;
export type WorkspaceKnowledgeClaimRecord = z.infer<typeof workspaceKnowledgeClaimRecordSchema>;

export type KnowledgeEntityRecord = z.infer<typeof knowledgeEntityRecordSchema>;
export type KnowledgeClaimRecord = z.infer<typeof knowledgeClaimRecordSchema>;
export type KnowledgeEvidenceRecord = z.infer<typeof knowledgeEvidenceRecordSchema>;
export type KnowledgeGraphResult = z.infer<typeof knowledgeGraphResultSchema>;


export const workspaceKnowledgeSourceRecordSchema = knowledgeSourceInputSchema.extend({
  id: z.string().uuid(),
  workspaceId: z.string().trim().min(1).max(128),
  createdBy: z.string().trim().min(1).max(128),
  createdAt: z.string().datetime(),
  documentCount: z.number().int().nonnegative()
}).strict();

export const workspaceKnowledgeDocumentRecordSchema = knowledgeDocumentInputSchema.extend({
  id: z.string().uuid(),
  sourceId: z.string().uuid(),
  workspaceId: z.string().trim().min(1).max(128),
  contentDigest: z.string().regex(/^[a-f0-9]{64}$/),
  characterCount: z.number().int().positive().max(MAX_KNOWLEDGE_DOCUMENT_CHARS),
  chunkCount: z.number().int().positive(),
  createdBy: z.string().trim().min(1).max(128),
  createdAt: z.string().datetime()
}).strict();

export const workspaceKnowledgeDocumentCreateCommandSchema = z.object({
  workspaceId: z.string().trim().min(1).max(128),
  source: knowledgeSourceInputSchema,
  document: knowledgeDocumentInputSchema,
  content: documentText,
  idempotencyKey: z.string().uuid()
}).strict();

export const workspaceKnowledgeSourcesListCommandSchema = z.object({
  workspaceId: z.string().trim().min(1).max(128),
  limit: z.number().int().min(1).max(100).default(50)
}).strict();

export const workspaceKnowledgeDocumentsListCommandSchema = z.object({
  workspaceId: z.string().trim().min(1).max(128),
  limit: z.number().int().min(1).max(100).default(100),
  offset: z.number().int().min(0).max(1_000_000_000).default(0)
}).strict();

export const workspaceKnowledgeSearchCommandSchema = z.object({
  workspaceId: z.string().trim().min(1).max(128),
  query: z.string().trim().min(1).max(200)
    .refine(value => /[\p{L}\p{N}]/u.test(value), "Search query must contain at least one letter or number.")
    .refine(value => (value.match(/[\p{L}\p{N}]+/gu)?.length ?? 0) <= 12, "Search query may contain at most 12 terms."),
  limit: z.number().int().min(1).max(50).default(20)
}).strict();

export type WorkspaceKnowledgeSourceRecord = z.infer<typeof workspaceKnowledgeSourceRecordSchema>;
export type WorkspaceKnowledgeDocumentRecord = z.infer<typeof workspaceKnowledgeDocumentRecordSchema>;
