import { z } from "zod";
import { principalScopeSchema } from "./organization.js";

export const knowledgeSourceTypeSchema = z.enum([
  "note",
  "document",
  "book",
  "paper",
  "documentation",
  "website",
  "repository",
  "course",
  "video",
  "conversation",
  "artifact",
  "other"
]);

export const knowledgeReviewStatusSchema = z.enum(["pending_review", "approved", "rejected", "archived"]);


export const knowledgeSourceRecordSchema = z.object({
  id: z.string().uuid(),
  scope: principalScopeSchema,
  sourceType: knowledgeSourceTypeSchema,
  title: z.string().min(1).max(200),
  uri: z.string().url().max(2048).optional(),
  license: z.string().min(1).max(160),
  reviewStatus: knowledgeReviewStatusSchema,
  sourceHash: z.string().regex(/^[a-f0-9]{64}$/),
  createdBy: z.string().min(1).max(128),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  chunkCount: z.number().int().nonnegative(),
  embeddingModels: z.array(z.string().min(1).max(320)).max(100)
}).strict();

export const knowledgeSourceCreateCommandSchema = z.object({
  scope: principalScopeSchema,
  sourceType: knowledgeSourceTypeSchema,
  title: z.string().trim().min(1).max(200),
  content: z.string().trim().min(1).max(1_000_000),
  uri: z.string().url().max(2048).optional(),
  license: z.string().trim().min(1).max(160).default("unknown"),
  idempotencyKey: z.string().uuid()
}).strict();

export const knowledgeSourceListCommandSchema = z.object({
  scope: principalScopeSchema,
  limit: z.number().int().min(1).max(100).default(50)
}).strict();

export const knowledgeSourceReviewCommandSchema = z.object({
  scope: principalScopeSchema,
  sourceId: z.string().uuid(),
  decision: z.enum(["approved", "rejected", "archived"]),
  reason: z.string().trim().min(3).max(1000)
}).strict();

export const knowledgeIndexCommandSchema = z.object({
  scope: principalScopeSchema,
  sourceId: z.string().uuid(),
  providerType: z.enum(["ollama", "nvidia-nim"]),
  modelId: z.string().trim().min(1).max(256),
  apiKey: z.string().min(24).max(512).optional(),
  cloudConsent: z.boolean().default(false)
}).strict().superRefine((value, ctx) => {
  if (value.providerType === "nvidia-nim" && (!value.cloudConsent || !value.apiKey)) {
    ctx.addIssue({ code: "custom", path: ["cloudConsent"], message: "NVIDIA indexing requires explicit cloud consent and a configured API key." });
  }
  if (value.providerType === "ollama" && (value.cloudConsent || value.apiKey)) {
    ctx.addIssue({ code: "custom", path: ["cloudConsent"], message: "Ollama indexing must remain local and must not include hosted credentials." });
  }
});

export const knowledgeSearchCommandSchema = z.object({
  scope: principalScopeSchema,
  query: z.string().trim().min(1).max(8000),
  limit: z.number().int().min(1).max(50).default(10),
  providerType: z.enum(["ollama", "nvidia-nim"]).optional(),
  modelId: z.string().trim().min(1).max(256).optional(),
  apiKey: z.string().min(24).max(512).optional(),
  cloudConsent: z.boolean().default(false),
  rerankModelId: z.string().trim().min(1).max(256).optional(),
  rerankApiKey: z.string().min(24).max(512).optional(),
  rerankCloudConsent: z.boolean().default(false)
}).strict().superRefine((value, ctx) => {
  if (value.providerType && !value.modelId) {
    ctx.addIssue({ code: "custom", path: ["modelId"], message: "Semantic search requires an embedding model." });
  }
  if (value.providerType === "nvidia-nim" && (!value.cloudConsent || !value.apiKey)) {
    ctx.addIssue({ code: "custom", path: ["cloudConsent"], message: "NVIDIA semantic search requires explicit cloud consent and a configured API key." });
  }
  if (value.providerType === "ollama" && (value.cloudConsent || value.apiKey)) {
    ctx.addIssue({ code: "custom", path: ["cloudConsent"], message: "Ollama semantic search must remain local and must not include hosted credentials." });
  }
  if (!value.providerType && (value.modelId || value.apiKey || value.cloudConsent)) {
    ctx.addIssue({ code: "custom", path: ["providerType"], message: "Choose an embedding provider when semantic search is requested." });
  }
  if (value.rerankModelId && (!value.rerankCloudConsent || !value.rerankApiKey)) {
    ctx.addIssue({ code: "custom", path: ["rerankCloudConsent"], message: "NVIDIA reranking requires explicit cloud consent and a configured API key." });
  }
  if (!value.rerankModelId && (value.rerankCloudConsent || value.rerankApiKey)) {
    ctx.addIssue({ code: "custom", path: ["rerankModelId"], message: "Choose a reranking model when requesting hosted reranking." });
  }
});

export type KnowledgeSourceType = z.infer<typeof knowledgeSourceTypeSchema>;
export type KnowledgeReviewStatus = z.infer<typeof knowledgeReviewStatusSchema>;
export type KnowledgeSourceRecord = {
  id: string;
  scope: { organizationId: string; ventureId: string };
  sourceType: KnowledgeSourceType;
  title: string;
  uri?: string;
  license: string;
  reviewStatus: KnowledgeReviewStatus;
  sourceHash: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  chunkCount: number;
  embeddingModels: string[];
};
export type KnowledgeSearchResult = {
  chunkId: string;
  sourceId: string;
  title: string;
  sourceType: KnowledgeSourceType;
  uri?: string;
  license: string;
  content: string;
  startOffset: number;
  endOffset: number;
  matchType: "full_text" | "semantic" | "reranked";
  score: number;
};
