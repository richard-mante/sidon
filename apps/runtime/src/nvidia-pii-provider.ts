import { z } from "zod";
import { assertNvidiaSpecialistModel } from "./nvidia-specialist-provider.js";
import {
  nvidiaPiiDetectionResultSchema,
  nvidiaPiiLabelSchema,
  type NvidiaPiiDetectionResult
} from "@sidon/contracts";

const NVIDIA_PII_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
const MAX_REQUEST_BYTES = 262_144;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;

const chatResponseSchema = z.object({
  choices: z.array(z.object({
    message: z.object({ content: z.string() }).passthrough()
  }).passthrough()).min(1).max(1)
}).passthrough();

const extractionSchema = z.object({
  entities: z.record(z.string(), z.array(z.object({
    text: z.string().min(1),
    start: z.number().int().nonnegative(),
    end: z.number().int().positive(),
    confidence: z.number().min(0).max(1).optional(),
    score: z.number().min(0).max(1).optional()
  }).passthrough().superRefine((value, ctx) => {
    if (value.confidence === undefined && value.score === undefined) {
      ctx.addIssue({ code: "custom", path: ["confidence"], message: "A PII confidence score is required." });
    }
  }))
}).passthrough();

export class NvidiaPiiProviderError extends Error {
  constructor(
    readonly code: "NVIDIA_PII_CREDENTIAL_INVALID" | "NVIDIA_PII_AUTHENTICATION_FAILED" | "NVIDIA_PII_RATE_LIMITED" | "NVIDIA_PII_QUOTA_OR_ACCESS" | "NVIDIA_PII_REQUEST_TOO_LARGE" | "NVIDIA_PII_REQUEST_FAILED" | "NVIDIA_PII_REQUEST_TIMEOUT" | "NVIDIA_PII_INVALID_RESPONSE",
    message: string
  ) {
    super(message);
    this.name = "NvidiaPiiProviderError";
  }
}

export async function detectNvidiaPii(
  text: string,
  labels: string[],
  apiKey: string,
  options: {
    threshold?: number;
    chunkLength?: number;
    overlap?: number;
    flatNer?: boolean;
    batchSize?: number;
  } = {},
  fetcher: typeof fetch = fetch
): Promise<NvidiaPiiDetectionResult> {
  assertNvidiaSpecialistModel("fastino/gliner2-pii", "pii_detection");
  if (apiKey.length < 24 || apiKey.length > 512 || !apiKey.startsWith("nvapi-") || !/^[A-Za-z0-9_-]+$/.test(apiKey)) {
    throw new NvidiaPiiProviderError("NVIDIA_PII_CREDENTIAL_INVALID", "SIDON could not validate the stored NVIDIA API credential.");
  }
  const parsedLabels = z.array(nvidiaPiiLabelSchema).min(1).max(42).safeParse(labels);
  if (!parsedLabels.success || new Set(labels).size !== labels.length) {
    throw new NvidiaPiiProviderError("NVIDIA_PII_REQUEST_FAILED", "Choose a unique, supported set of PII labels.");
  }
  if (!text || text.length > 16_384) {
    throw new NvidiaPiiProviderError("NVIDIA_PII_REQUEST_TOO_LARGE", "PII detection supports text up to 16,384 characters.");
  }

  const threshold = options.threshold ?? 0.3;
  const chunkLength = options.chunkLength ?? 384;
  const overlap = options.overlap ?? 128;
  const batchSize = options.batchSize ?? 8;
  const flatNer = options.flatNer ?? false;
  if (threshold < 0.01 || threshold > 1 || chunkLength < 64 || chunkLength > 2048 || overlap < 0 || overlap > 512 || overlap >= chunkLength || batchSize < 1 || batchSize > 16) {
    throw new NvidiaPiiProviderError("NVIDIA_PII_REQUEST_FAILED", "PII detection options are outside the documented limits.");
  }

  const body = {
    model: "fastino/gliner2-pii",
    messages: [{ role: "user", content: text }],
    labels,
    threshold,
    chunk_length: chunkLength,
    overlap,
    flat_ner: flatNer,
    batch_size: batchSize,
    stream: false
  };
  if (Buffer.byteLength(JSON.stringify(body), "utf8") > MAX_REQUEST_BYTES) {
    throw new NvidiaPiiProviderError("NVIDIA_PII_REQUEST_TOO_LARGE", "PII detection request exceeds NVIDIA's 256 KiB limit.");
  }

  let response: Response;
  try {
    response = await fetcher(NVIDIA_PII_URL, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(45_000),
      redirect: "error"
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new NvidiaPiiProviderError("NVIDIA_PII_REQUEST_TIMEOUT", "NVIDIA PII detection timed out. Try a shorter document or a local privacy filter.");
    }
    throw new NvidiaPiiProviderError("NVIDIA_PII_REQUEST_FAILED", "SIDON could not reach NVIDIA's PII detection endpoint.");
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new NvidiaPiiProviderError("NVIDIA_PII_AUTHENTICATION_FAILED", "NVIDIA rejected the stored API key or PII model access.");
    }
    if (response.status === 402) {
      throw new NvidiaPiiProviderError("NVIDIA_PII_QUOTA_OR_ACCESS", "NVIDIA requires additional access or credits for PII detection.");
    }
    if (response.status === 429) {
      throw new NvidiaPiiProviderError("NVIDIA_PII_RATE_LIMITED", "NVIDIA PII detection is busy. Wait before trying again.");
    }
    if (response.status === 413) {
      throw new NvidiaPiiProviderError("NVIDIA_PII_REQUEST_TOO_LARGE", "NVIDIA rejected the PII request because it exceeded the request size limit.");
    }
    if (response.status === 408) {
      throw new NvidiaPiiProviderError("NVIDIA_PII_REQUEST_TIMEOUT", "NVIDIA's PII gateway could not receive the request within its upload budget.");
    }
    if (response.status === 404 || response.status === 503) {
      throw new NvidiaPiiProviderError("NVIDIA_PII_REQUEST_FAILED", "The NVIDIA PII model is temporarily unavailable.");
    }
    if (response.status === 422) {
      throw new NvidiaPiiProviderError("NVIDIA_PII_REQUEST_FAILED", "NVIDIA rejected the PII request settings or label selection.");
    }
    throw new NvidiaPiiProviderError("NVIDIA_PII_REQUEST_FAILED", "NVIDIA PII detection failed (HTTP " + response.status + ").");
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new NvidiaPiiProviderError("NVIDIA_PII_INVALID_RESPONSE", "NVIDIA returned an unexpected PII response type.");
  }

  let raw: unknown;
  try {
    const responseText = await response.text();
    if (Buffer.byteLength(responseText, "utf8") > MAX_RESPONSE_BYTES) {
      throw new Error("response too large");
    }
    raw = JSON.parse(responseText) as unknown;
  } catch {
    throw new NvidiaPiiProviderError("NVIDIA_PII_INVALID_RESPONSE", "NVIDIA returned an invalid PII response.");
  }

  const chat = chatResponseSchema.safeParse(raw);
  if (!chat.success) {
    throw new NvidiaPiiProviderError("NVIDIA_PII_INVALID_RESPONSE", "NVIDIA returned an incomplete PII response.");
  }
  let extraction: unknown;
  try {
    extraction = JSON.parse(chat.data.choices[0]!.message.content) as unknown;
  } catch {
    throw new NvidiaPiiProviderError("NVIDIA_PII_INVALID_RESPONSE", "NVIDIA returned an invalid PII extraction payload.");
  }
  const parsed = extractionSchema.safeParse(extraction);
  if (!parsed.success) {
    throw new NvidiaPiiProviderError("NVIDIA_PII_INVALID_RESPONSE", "NVIDIA returned an unexpected PII extraction structure.");
  }

  const codePoints = Array.from(text);
  const entities: NvidiaPiiDetectionResult["entities"] = [];
  for (const [label, matches] of Object.entries(parsed.data.entities)) {
    if (!nvidiaPiiLabelSchema.safeParse(label).success || !labels.includes(label)) {
      throw new NvidiaPiiProviderError("NVIDIA_PII_INVALID_RESPONSE", "NVIDIA returned an unsupported PII label.");
    }
    for (const match of matches) {
      if (match.end <= match.start || match.end > codePoints.length || codePoints.slice(match.start, match.end).join("") !== match.text) {
        throw new NvidiaPiiProviderError("NVIDIA_PII_INVALID_RESPONSE", "NVIDIA returned an invalid PII character span.");
      }
      entities.push({ label: label as NvidiaPiiDetectionResult["entities"][number]["label"], text: match.text, start: match.start, end: match.end, confidence: match.confidence ?? match.score! });
    }
  }
  entities.sort((a, b) => a.start - b.start || a.end - b.end || a.label.localeCompare(b.label));

  return nvidiaPiiDetectionResultSchema.parse({
    provider: "nvidia-nim",
    modelId: "fastino/gliner2-pii",
    textLength: codePoints.length,
    entities,
    completedAt: new Date().toISOString()
  });
}
