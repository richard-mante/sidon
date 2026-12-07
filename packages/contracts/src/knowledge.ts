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
