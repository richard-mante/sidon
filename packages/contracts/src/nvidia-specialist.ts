import { z } from "zod";
import { principalScopeSchema } from "./organization.js";

export const nvidiaEmbeddingModelIdSchema = z.enum([
  "nvidia/nemotron-3.5-embed-1b",
  "nvidia/nemotron-3.5-embed-8b"
]);

export const nvidiaRerankModelIdSchema = z.literal("nvidia/nemotron-3.5-rerank-8b");

export const nvidiaEmbeddingCommandSchema = z.object({
  scope: principalScopeSchema,
  modelId: nvidiaEmbeddingModelIdSchema,
  input: z.array(z.string().trim().min(1).max(24000)).min(1).max(64),
  inputType: z.enum(["query", "passage"]),
  apiKey: z.string().min(24).max(512).optional()
}).strict().superRefine((value, ctx) => {
  if (!value.apiKey) {
    ctx.addIssue({ code: "custom", path: ["apiKey"], message: "The native host must provide the stored NVIDIA credential." });
  }
  if (value.inputType === "query" && value.input.length !== 1) {
    ctx.addIssue({ code: "custom", path: ["input"], message: "Query embeddings accept one query at a time." });
  }
});

export const nvidiaRerankCommandSchema = z.object({
  scope: principalScopeSchema,
  modelId: nvidiaRerankModelIdSchema,
  query: z.string().trim().min(1).max(8000),
  passages: z.array(z.string().trim().min(1).max(12000)).min(1).max(128),
  apiKey: z.string().min(24).max(512).optional()
}).strict().superRefine((value, ctx) => {
  if (!value.apiKey) {
    ctx.addIssue({ code: "custom", path: ["apiKey"], message: "The native host must provide the stored NVIDIA credential." });
  }
});

export const nvidiaEmbeddingResultSchema = z.object({
  provider: z.literal("nvidia-nim"),
  modelId: nvidiaEmbeddingModelIdSchema,
  inputType: z.enum(["query", "passage"]),
  embeddings: z.array(z.object({
    index: z.number().int().nonnegative(),
    vector: z.array(z.number().finite()).min(128).max(4096)
  }).strict()).min(1).max(64),
  completedAt: z.string().datetime()
}).strict();

export const nvidiaRerankResultSchema = z.object({
  provider: z.literal("nvidia-nim"),
  modelId: nvidiaRerankModelIdSchema,
  rankings: z.array(z.object({
    index: z.number().int().nonnegative(),
    logit: z.number().finite()
  }).strict()).min(1).max(128),
  completedAt: z.string().datetime()
}).strict();

export type NvidiaEmbeddingCommand = z.infer<typeof nvidiaEmbeddingCommandSchema>;
export type NvidiaRerankCommand = z.infer<typeof nvidiaRerankCommandSchema>;
export type NvidiaEmbeddingResult = z.infer<typeof nvidiaEmbeddingResultSchema>;
export type NvidiaRerankResult = z.infer<typeof nvidiaRerankResultSchema>;
