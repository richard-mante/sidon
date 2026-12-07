import { z } from "zod";
import { principalScopeSchema } from "./organization.js";

export const nvidiaPiiLabels = [
  "person", "full_name", "first_name", "middle_name", "last_name", "date_of_birth",
  "email", "phone_number", "address", "street_address", "city", "state_or_region", "postal_code", "country",
  "government_id", "national_id_number", "passport_number", "drivers_license_number", "license_number", "tax_id", "tax_number",
  "bank_account", "account_number", "routing_number", "iban", "payment_card", "card_number", "card_expiry", "card_cvv",
  "username", "ip_address", "account_id", "sensitive_account_id",
  "password", "secret", "api_key", "access_token", "recovery_code",
  "sensitive_date", "document_date", "expiration_date", "transaction_date"
] as const;

export const nvidiaPiiLabelSchema = z.enum(nvidiaPiiLabels);

export const nvidiaPiiDetectionCommandSchema = z.object({
  scope: principalScopeSchema,
  text: z.string().min(1).max(16_384),
  labels: z.array(nvidiaPiiLabelSchema).min(1).max(42).refine(labels => new Set(labels).size === labels.length, "PII labels must be unique."),
  threshold: z.number().min(0.01).max(1).default(0.3),
  chunkLength: z.number().int().min(64).max(2048).default(384),
  overlap: z.number().int().min(0).max(512).default(128),
  flatNer: z.boolean().default(false),
  batchSize: z.number().int().min(1).max(16).default(8),
  apiKey: z.string().min(24).max(512).optional()
}).strict().superRefine((value, ctx) => {
  if (!value.apiKey) {
    ctx.addIssue({ code: "custom", path: ["apiKey"], message: "The native host must provide the stored NVIDIA credential." });
  }
  if (value.overlap >= value.chunkLength) {
    ctx.addIssue({ code: "custom", path: ["overlap"], message: "Overlap must be smaller than chunk length." });
  }
});

export const nvidiaPiiDetectionResultSchema = z.object({
  provider: z.literal("nvidia-nim"),
  modelId: z.literal("fastino/gliner2-pii"),
  textLength: z.number().int().nonnegative(),
  entities: z.array(z.object({
    label: nvidiaPiiLabelSchema,
    text: z.string().min(1),
    start: z.number().int().nonnegative(),
    end: z.number().int().positive(),
    confidence: z.number().min(0).max(1)
  }).strict()).max(2048),
  completedAt: z.string().datetime()
}).strict();

export type NvidiaPiiDetectionCommand = z.infer<typeof nvidiaPiiDetectionCommandSchema>;
export type NvidiaPiiDetectionResult = z.infer<typeof nvidiaPiiDetectionResultSchema>;
