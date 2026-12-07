import { z } from "zod";

export const nvidiaEmbeddingCommandSchema = z.object({
  modelId: z.enum(["nvidia/nemotron-3.5-embed-1b", "nvidia/nemotron-3.5-embed-8b"]),
  inputs: z.array(z.string().trim().min(1).max(12000)).min(1).max(64),
  inputType: z.enum(["passage", "query"]),
  apiKey: z.string().min(24).max(512)
}).strict().superRefine((value, ctx) => {
  if (value.inputType === "query" && value.inputs.length !== 1) {
    ctx.addIssue({ code: "custom", path: ["inputs"], message: "Query mode accepts exactly one query at a time." });
  }
});

export const nvidiaRerankCommandSchema = z.object({
  modelId: z.literal("nvidia/nemotron-3.5-rerank-8b"),
  query: z.string().trim().min(1).max(8000),
  passages: z.array(z.string().trim().min(1).max(12000)).min(1).max(512),
  apiKey: z.string().min(24).max(512)
}).strict();

export type NvidiaEmbeddingCommand = z.infer<typeof nvidiaEmbeddingCommandSchema>;
export type NvidiaRerankCommand = z.infer<typeof nvidiaRerankCommandSchema>;
