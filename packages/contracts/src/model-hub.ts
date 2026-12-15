import { z } from "zod";

export const modelProviderTypeSchema = z.enum([
  "ollama",
  "nvidia-nim",
  "openai-compatible",
  "openai",
  "anthropic",
  "google-gemini"
]);

export const modelConnectionClassSchema = z.enum(["local", "hosted", "gateway"]);
export const modelConnectionStatusSchema = z.enum(["not_tested", "connected", "unavailable", "error", "disabled"]);
export const modelDataPolicySchema = z.enum(["local_only", "cloud_allowed"]);
export const modelCredentialModeSchema = z.enum(["none", "api_key", "provider_login"]);

export const modelCapabilitySchema = z.enum([
  "general_chat",
  "reasoning",
  "coding",
  "agentic_coding",
  "tool_calling",
  "vision_understanding",
  "image_generation",
  "video_understanding",
  "video_generation",
  "embeddings",
  "reranking",
  "document_parsing",
  "ocr",
  "speech_to_text",
  "text_to_speech",
  "translation",
  "safety_classification",
  "pii_detection",
  "structured_prediction",
  "audio_enhancement",
  "body_pose",
  "autonomous_driving_perception",
  "scientific_design"
]);

export const modelTaskSchema = z.enum([
  "conversation",
  "planning",
  "coding",
  "agentic_coding",
  "knowledge_embedding",
  "knowledge_reranking",
  "document_ingestion",
  "vision_analysis",
  "image_generation",
  "video_analysis",
  "video_generation",
  "speech_transcription",
  "speech_generation",
  "translation",
  "content_safety",
  "pii_detection",
  "structured_prediction",
  "audio_enhancement",
  "scientific_design",
  "body_pose",
  "autonomous_driving_perception"
]);

export const modelModalitySchema = z.enum(["text", "image", "audio", "video", "structured_data"]);
export const modelSupportLevelSchema = z.enum(["supported", "unsupported", "unknown"]);
export const modelAvailabilitySchema = z.enum(["available", "unavailable", "deprecated", "preview", "unknown"]);
export const modelAccessClassSchema = z.enum(["free_endpoint", "paid_api", "subscription", "local_only", "trial", "unknown"]);
export const modelDeploymentModeSchema = z.enum(["hosted", "downloadable", "local"]);
export const modelCatalogueSourceSchema = z.enum(["provider_discovery", "curated_catalogue", "user_defined"]);

export const modelProviderConnectionSchema = z.object({
  id: z.string().uuid(),
  providerType: modelProviderTypeSchema,
  displayName: z.string().trim().min(1).max(120),
  connectionClass: modelConnectionClassSchema,
  baseUrl: z.string().url().max(2048).optional(),
  credentialMode: modelCredentialModeSchema,
  hasCredential: z.boolean(),
  dataPolicy: modelDataPolicySchema,
  allowRemoteLocalEndpoint: z.boolean().default(false),
  status: modelConnectionStatusSchema,
  lastTestedAt: z.string().datetime().optional(),
  lastErrorCode: z.string().trim().min(1).max(120).optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime()
}).strict().superRefine((value, ctx) => {
  if (value.providerType === "ollama" && value.connectionClass !== "local") {
    ctx.addIssue({ code: "custom", path: ["connectionClass"], message: "Ollama daemon connections must be classified as local." });
  }
  if (value.providerType === "nvidia-nim" && value.connectionClass !== "hosted") {
    ctx.addIssue({ code: "custom", path: ["connectionClass"], message: "NVIDIA NIM connections must be classified as hosted." });
  }
  if ((value.providerType === "openai" || value.providerType === "anthropic" || value.providerType === "google-gemini") && value.connectionClass !== "hosted" && value.connectionClass !== "gateway") {
    ctx.addIssue({ code: "custom", path: ["connectionClass"], message: "This provider must use a hosted or gateway connection." });
  }
  if (value.providerType === "ollama" && value.credentialMode !== "none") {
    ctx.addIssue({ code: "custom", path: ["credentialMode"], message: "Local Ollama connections do not use provider API credentials." });
  }
  if (value.connectionClass === "local" && value.dataPolicy !== "local_only") {
    ctx.addIssue({ code: "custom", path: ["dataPolicy"], message: "Local inference connections must retain the local-only data policy." });
  }
  if (value.connectionClass === "local" && !value.baseUrl) {
    ctx.addIssue({ code: "custom", path: ["baseUrl"], message: "Local model connections require an explicit endpoint." });
  }
});


export const modelProviderConnectionCreateSchema = z.object({
  providerType: modelProviderTypeSchema,
  displayName: z.string().trim().min(1).max(120),
  connectionClass: modelConnectionClassSchema,
  baseUrl: z.string().url().max(2048).optional(),
  credentialMode: modelCredentialModeSchema,
  dataPolicy: modelDataPolicySchema,
  allowRemoteLocalEndpoint: z.boolean().default(false)
}).strict().superRefine((value, ctx) => {
  if (value.providerType === "nvidia-nim" && value.connectionClass !== "hosted") {
    ctx.addIssue({ code: "custom", message: "NVIDIA NIM must be configured as a hosted connection.", path: ["connectionClass"] });
  }
  if ((value.providerType === "openai" || value.providerType === "anthropic" || value.providerType === "google-gemini") && value.connectionClass !== "hosted" && value.connectionClass !== "gateway") {
    ctx.addIssue({ code: "custom", message: "This provider must use a hosted or gateway connection.", path: ["connectionClass"] });
  }
  if (value.providerType === "ollama") {
    if (value.connectionClass !== "local" || value.credentialMode !== "none" || value.dataPolicy !== "local_only" || !value.baseUrl) {
      ctx.addIssue({ code: "custom", message: "Ollama must be configured as a local, credential-free, local-only endpoint.", path: ["providerType"] });
    }
  }
  if (value.connectionClass === "local" && value.dataPolicy !== "local_only") {
    ctx.addIssue({ code: "custom", message: "Local model connections must use the local-only data policy.", path: ["dataPolicy"] });
  }
  if (value.providerType === "openai-compatible" && !value.baseUrl) {
    ctx.addIssue({ code: "custom", message: "Compatible endpoints require an explicit base URL.", path: ["baseUrl"] });
  }
});

export const modelProviderConnectionIdSchema = z.object({
  connectionId: z.string().uuid()
}).strict();

export const modelRecordSchema = z.object({
  id: z.string().trim().min(1).max(256),
  providerType: modelProviderTypeSchema,
  providerModelId: z.string().trim().min(1).max(256),
  publisher: z.string().trim().min(1).max(120),
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().min(1).max(4000),
  capabilities: z.array(modelCapabilitySchema).max(40),
  inputModalities: z.array(modelModalitySchema).max(10),
  outputModalities: z.array(modelModalitySchema).max(10),
  toolCalling: modelSupportLevelSchema,
  structuredOutput: modelSupportLevelSchema,
  streaming: modelSupportLevelSchema,
  contextWindowTokens: z.number().int().positive().max(10_000_000).optional(),
  maxOutputTokens: z.number().int().positive().max(10_000_000).optional(),
  deploymentModes: z.array(modelDeploymentModeSchema).min(1).max(3),
  accessClass: modelAccessClassSchema,
  accessNotes: z.string().trim().max(2000).default(""),
  availability: modelAvailabilitySchema,
  source: modelCatalogueSourceSchema,
  sourceUrl: z.string().url().max(2048).optional(),
  lastVerifiedAt: z.string().datetime(),
  tags: z.array(z.string().trim().min(1).max(64)).max(40).default([])
}).strict();

export const modelProfileSchema = z.object({
  id: z.string().trim().min(1).max(128),
  version: z.number().int().min(1),
  name: z.string().trim().min(1).max(160),
  modelId: z.string().trim().min(1).max(256),
  taskTypes: z.array(modelTaskSchema).min(1).max(30),
  temperature: z.number().min(0).max(2).optional(),
  topP: z.number().min(0).max(1).optional(),
  maxOutputTokens: z.number().int().positive().max(1_000_000).optional(),
  timeoutMs: z.number().int().min(1000).max(600_000).default(120_000),
  createdAt: z.string().datetime(),
  createdBy: z.string().trim().min(1).max(128)
}).strict();

export const modelProfileCreateCommandSchema = z.object({
  id: z.string().trim().min(1).max(128).regex(/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/),
  name: z.string().trim().min(1).max(160),
  modelId: z.string().trim().min(1).max(256).startsWith("ollama/"),
  taskTypes: z.array(modelTaskSchema).min(1).max(30),
  temperature: z.number().min(0).max(2).optional(),
  topP: z.number().min(0).max(1).optional(),
  maxOutputTokens: z.number().int().positive().max(1_000_000).optional(),
  timeoutMs: z.number().int().min(1000).max(600_000).default(120_000)
}).strict().superRefine((value, ctx) => {
  if (new Set(value.taskTypes).size !== value.taskTypes.length) {
    ctx.addIssue({ code: "custom", path: ["taskTypes"], message: "Model profile task types must be unique." });
  }
});

export const modelProfileListCommandSchema = z.object({
  limit: z.number().int().min(1).max(100).default(50)
}).strict();

export const modelTaskAssignmentSchema = z.object({
  taskType: modelTaskSchema,
  modelProfileId: z.string().trim().min(1).max(128),
  modelProfileVersion: z.number().int().min(1),
  scope: z.object({
    organizationId: z.string().trim().min(1).max(128),
    ventureId: z.string().trim().min(1).max(128).optional(),
    departmentId: z.string().trim().min(1).max(128).optional(),
    agentId: z.string().trim().min(1).max(128).optional()
  }).strict(),
  createdAt: z.string().datetime(),
  createdBy: z.string().trim().min(1).max(128)
}).strict();

export const modelTaskAssignmentCreateCommandSchema = z.object({
  taskType: modelTaskSchema,
  modelProfileId: z.string().trim().min(1).max(128),
  modelProfileVersion: z.number().int().min(1),
  scope: z.object({
    organizationId: z.string().trim().min(1).max(128),
    ventureId: z.string().trim().min(1).max(128),
    agentId: z.string().trim().min(1).max(128)
  }).strict()
}).strict();

export const modelTaskAssignmentListCommandSchema = z.object({
  scope: z.object({
    organizationId: z.string().trim().min(1).max(128),
    ventureId: z.string().trim().min(1).max(128),
    agentId: z.string().trim().min(1).max(128)
  }).strict()
}).strict();

export const modelTaskAssignmentResolveCommandSchema = modelTaskAssignmentListCommandSchema.extend({
  taskType: modelTaskSchema
}).strict();

export const modelRoutePolicySchema = z.object({
  taskType: modelTaskSchema,
  requiredCapabilities: z.array(modelCapabilitySchema).min(1).max(20),
  dataPolicy: modelDataPolicySchema.default("local_only"),
  preferredModelId: z.string().trim().min(1).max(256).optional(),
  allowFallback: z.boolean().default(false)
}).strict();

export type ModelProviderType = z.infer<typeof modelProviderTypeSchema>;
export type ModelConnectionClass = z.infer<typeof modelConnectionClassSchema>;
export type ModelConnectionStatus = z.infer<typeof modelConnectionStatusSchema>;
export type ModelDataPolicy = z.infer<typeof modelDataPolicySchema>;
export type ModelCapability = z.infer<typeof modelCapabilitySchema>;
export type ModelTask = z.infer<typeof modelTaskSchema>;
export type ModelModality = z.infer<typeof modelModalitySchema>;
export type ModelRecord = z.infer<typeof modelRecordSchema>;
export type ModelProviderConnection = z.infer<typeof modelProviderConnectionSchema>;
export type ModelProviderConnectionCreate = z.infer<typeof modelProviderConnectionCreateSchema>;
export type ModelProfile = z.infer<typeof modelProfileSchema>;
export type ModelTaskAssignment = z.infer<typeof modelTaskAssignmentSchema>;
export type ModelRoutePolicy = z.infer<typeof modelRoutePolicySchema>;


export const nvidiaEmbeddingsCommandSchema = z.object({
  modelId: z.string().trim().min(1).max(256),
  inputs: z.array(z.string().trim().min(1).max(40000)).min(1).max(64),
  inputType: z.enum(["query", "passage"]),
  apiKey: z.string().min(24).max(512),
  cloudConsent: z.literal(true)
}).strict();

export const nvidiaRerankCommandSchema = z.object({
  modelId: z.string().trim().min(1).max(256),
  query: z.string().trim().min(1).max(16000),
  passages: z.array(z.string().trim().min(1).max(40000)).min(1).max(128),
  apiKey: z.string().min(24).max(512),
  cloudConsent: z.literal(true)
}).strict();


export const nvidiaParseDocumentPageCommandSchema = z.object({
  modelId: z.string().trim().min(1).max(256),
  imageDataUrl: z.string().min(32).max(16_777_216),
  apiKey: z.string().min(24).max(512),
  cloudConsent: z.literal(true)
}).strict();

export const nvidiaImageAnalysisCommandSchema = z.object({
  modelId: z.string().trim().min(1).max(256),
  prompt: z.string().trim().min(1).max(8000),
  imageDataUrl: z.string().min(32).max(16_777_216),
  apiKey: z.string().min(24).max(512),
  cloudConsent: z.literal(true)
}).strict();

export const nvidiaContentSafetyCommandSchema = z.object({
  modelId: z.string().trim().min(1).max(256),
  input: z.string().trim().min(1).max(12000),
  responseText: z.string().trim().min(1).max(12000).optional(),
  apiKey: z.string().min(24).max(512),
  cloudConsent: z.literal(true)
}).strict();


export const nvidiaStructuredPredictionCommandSchema = z.object({
  modelId: z.string().trim().min(1).max(256),
  payload: z.record(z.string(), z.unknown()),
  apiKey: z.string().min(24).max(512),
  cloudConsent: z.literal(true)
}).strict();

export const nvidiaPiiLabelSchema = z.enum([
  "person", "full_name", "first_name", "middle_name", "last_name", "date_of_birth",
  "email", "phone_number", "address", "street_address", "city", "state_or_region", "postal_code", "country",
  "government_id", "national_id_number", "passport_number", "drivers_license_number", "license_number", "tax_id", "tax_number",
  "bank_account", "account_number", "routing_number", "iban", "payment_card", "card_number", "card_expiry", "card_cvv",
  "username", "ip_address", "account_id", "sensitive_account_id",
  "password", "secret", "api_key", "access_token", "recovery_code",
  "sensitive_date", "document_date", "expiration_date", "transaction_date"
]);

export const nvidiaPiiDetectionCommandSchema = z.object({
  modelId: z.literal("fastino/gliner2-pii"),
  text: z.string().min(1).max(16_384).refine(value => value.trim().length > 0),
  labels: z.array(nvidiaPiiLabelSchema).min(1).max(42),
  threshold: z.number().min(0.01).max(1).default(0.3),
  chunkLength: z.number().int().min(64).max(2048).default(384),
  overlap: z.number().int().min(0).max(512).default(128),
  flatNer: z.boolean().default(false),
  batchSize: z.number().int().min(1).max(16).default(8),
  apiKey: z.string().min(24).max(512),
  cloudConsent: z.literal(true)
}).strict().superRefine((value, ctx) => {
  if (value.overlap >= value.chunkLength) {
    ctx.addIssue({ code: "custom", path: ["overlap"], message: "PII detection overlap must be smaller than chunk length." });
  }
  if (new Set(value.labels).size !== value.labels.length) {
    ctx.addIssue({ code: "custom", path: ["labels"], message: "PII detection labels must be unique." });
  }
});

export const nvidiaIsingCalibrationCommandSchema = z.object({
  modelId: z.literal("nvidia/ising-calibration-1.5-31b"),
  prompt: z.string().min(1).max(8_000).refine(value => value.trim().length > 0),
  imageDataUrl: z.string().min(32).max(262_144),
  maxTokens: z.number().int().min(1).max(32_768).default(8_192),
  temperature: z.number().min(0).max(1).default(0.2),
  topP: z.number().min(0).max(1).default(1),
  apiKey: z.string().min(24).max(512),
  cloudConsent: z.literal(true)
}).strict();


export const nvidiaBnrEnhanceCommandSchema = z.object({
  modelId: z.literal("background-noise-removal"),
  dataRoot: z.string().min(1).max(4_096),
  inputPath: z.string().min(1).max(4_096),
  outputPath: z.string().min(1).max(4_096),
  intensityRatio: z.number().min(0).max(1).default(1),
  apiKey: z.string().min(24).max(512),
  cloudConsent: z.literal(true)
}).strict();
