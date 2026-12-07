import { z } from "zod";
import { assertNvidiaSpecialistModel, NvidiaSpecialistProviderError, postNvidiaSpecialistJson, validateNvidiaApiKey } from "./nvidia-specialist-provider.js";

const columnSchema = z.object({
  dtype: z.string().min(1).max(64),
  stype: z.string().min(1).max(64).optional(),
  nullable: z.boolean().optional()
}).passthrough();

const tableDataSchema = z.object({
  format: z.literal("arrays"),
  columns: z.array(z.string().min(1).max(128)).min(1).max(256),
  rows: z.array(z.array(z.unknown()).max(256)).max(10_000)
}).strict().superRefine((table, ctx) => {
  table.rows.forEach((row, index) => {
    if (row.length !== table.columns.length) {
      ctx.addIssue({ code: "custom", path: ["rows", index], message: "Every table row must match the declared column count." });
    }
  });
});

const tableDescriptorSchema = z.object({
  columns: z.record(z.string(), columnSchema),
  primary_key: z.union([z.string().min(1), z.array(z.string().min(1)).min(1).max(8)]).optional()
}).passthrough();

const structuredPredictionPayloadSchema = z.object({
  model: z.enum(["kumo-tabular", "kumo-relational"]),
  task: z.record(z.string(), z.unknown()),
  schema: z.object({
    instance_table: tableDescriptorSchema,
    related_tables: z.record(z.string(), tableDescriptorSchema),
    relationships: z.array(z.record(z.string(), z.unknown())).max(256)
  }).strict(),
  context: z.object({
    instance_table: tableDataSchema,
    related_tables: z.record(z.string(), tableDataSchema)
  }).strict(),
  predict: z.object({
    instance_table: tableDataSchema,
    related_tables: z.record(z.string(), tableDataSchema)
  }).strict(),
  output: z.object({ fields: z.array(z.string().min(1).max(128)).min(1).max(32) }).passthrough(),
  inference: z.record(z.string(), z.unknown()).optional(),
  metadata: z.record(z.string(), z.unknown()).optional()
}).strict();

const predictionResponseSchema = z.object({
  id: z.string().min(1).max(1024),
  model: z.string().min(1).max(1024),
  predictions: z.array(z.object({
    row_index: z.number().int().nonnegative(),
    id: z.string().max(1024).optional(),
    prediction: z.unknown().optional(),
    probabilities: z.record(z.string(), z.number().finite()).optional(),
    scores: z.array(z.number().finite()).optional(),
    rankings: z.array(z.record(z.string(), z.unknown())).optional(),
    quantiles: z.record(z.string(), z.unknown()).optional(),
    explanation: z.record(z.string(), z.unknown()).optional(),
    metadata: z.record(z.string(), z.unknown()).optional()
  }).passthrough()).max(10_000),
  metadata: z.record(z.string(), z.unknown())
}).passthrough();

const MODEL_ENDPOINTS = {
  "nvidia/kumo-tabular": {
    requestModel: "kumo-tabular",
    url: "https://ai.api.nvidia.com/v1/structured-data/nvidia/kumo-tabular/predictions"
  },
  "nvidia/kumo-relational": {
    requestModel: "kumo-relational",
    url: "https://ai.api.nvidia.com/v1/structured-data/nvidia/kumo-relational/predictions"
  }
} as const;

export async function runNvidiaStructuredPrediction(
  modelId: string,
  payload: unknown,
  apiKey: string,
  fetcher: typeof fetch = fetch
): Promise<{ provider: "nvidia-nim"; model: string; predictions: Array<Record<string, unknown>>; metadata: Record<string, unknown>; completedAt: string }> {
  assertNvidiaSpecialistModel(modelId, "structured_prediction");
  validateNvidiaApiKey(apiKey);
  const endpoint = MODEL_ENDPOINTS[modelId as keyof typeof MODEL_ENDPOINTS];
  if (!endpoint) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_MODEL_NOT_SUPPORTED", "This structured NVIDIA model is not available in SIDON's verified catalogue.");
  }
  const parsed = structuredPredictionPayloadSchema.safeParse(payload);
  if (!parsed.success || parsed.data.model !== endpoint.requestModel) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "The Kumo request must include a valid task, schema, labeled context, prediction rows and matching model family.");
  }
  const bodyText = JSON.stringify(parsed.data);
  if (Buffer.byteLength(bodyText, "utf8") > 2 * 1024 * 1024) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "The structured-data payload exceeds SIDON's 2 MiB request limit.");
  }
  const predictionRows = parsed.data.predict.instance_table.rows.length;
  if (predictionRows < 1 || predictionRows > 10_000) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "Provide between 1 and 10,000 prediction rows.");
  }
  const result = await postNvidiaSpecialistJson(endpoint.url, apiKey, parsed.data as unknown as Record<string, unknown>, fetcher);
  const response = predictionResponseSchema.safeParse(result);
  if (!response.success || response.data.model !== endpoint.requestModel || response.data.predictions.length !== predictionRows || response.data.predictions.some((prediction, index) => prediction.row_index !== index)) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "Kumo returned an incomplete or invalid prediction response.");
  }
  return {
    provider: "nvidia-nim",
    model: modelId,
    predictions: response.data.predictions as Array<Record<string, unknown>>,
    metadata: response.data.metadata,
    completedAt: new Date().toISOString()
  };
}
