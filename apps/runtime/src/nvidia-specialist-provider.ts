import { z } from "zod";
import { nvidiaFreeEndpoints, nvidiaPiiLabels, type NvidiaPiiDetectionResult } from "@sidon/contracts";

const EMBEDDING_URL = "https://integrate.api.nvidia.com/v1/embeddings";
const RERANK_1B_URL = "https://ai.api.nvidia.com/v1/retrieval/nvidia/nemotron-3.5-rerank-1b/reranking";
const RERANK_8B_URL = "https://ai.api.nvidia.com/v1/retrieval/nvidia/nemotron-3.5-rerank-8b/reranking";
const MAX_RESPONSE_BYTES = 8 * 1024 * 1024;

const embeddingResponseSchema = z.object({
  data: z.array(z.object({
    index: z.number().int().nonnegative(),
    embedding: z.array(z.number().finite()).min(1)
  }).passthrough()).min(1)
}).passthrough();

const rerankResponseSchema = z.object({
  rankings: z.array(z.object({
    index: z.number().int().nonnegative(),
    logit: z.number().finite()
  }).strict()).min(1)
}).passthrough();

export class NvidiaSpecialistProviderError extends Error {
  constructor(
    readonly code: "NVIDIA_SPECIALIST_MODEL_NOT_SUPPORTED" | "NVIDIA_SPECIALIST_CREDENTIAL_INVALID" | "NVIDIA_SPECIALIST_AUTHENTICATION_FAILED" | "NVIDIA_SPECIALIST_QUOTA_OR_ACCESS" | "NVIDIA_SPECIALIST_RATE_LIMITED" | "NVIDIA_SPECIALIST_REQUEST_FAILED" | "NVIDIA_SPECIALIST_REQUEST_TIMEOUT" | "NVIDIA_SPECIALIST_INVALID_RESPONSE" | "NVIDIA_SPECIALIST_INVALID_IMAGE" | "NVIDIA_SPECIALIST_PARSE_FAILED" | "NVIDIA_SPECIALIST_CLASSIFICATION_FAILED",
    message: string
  ) {
    super(message);
    this.name = "NvidiaSpecialistProviderError";
  }
}

export function validateNvidiaApiKey(apiKey: string): void {
  if (
    apiKey.length < 24 ||
    apiKey.length > 512 ||
    !apiKey.startsWith("nvapi-") ||
    !/^[A-Za-z0-9_-]+$/.test(apiKey)
  ) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_CREDENTIAL_INVALID", "SIDON could not validate the stored NVIDIA API credential.");
  }
}

export function assertNvidiaSpecialistModel(modelId: string, operation: "embeddings" | "reranking" | "document_parsing" | "vision" | "safety_classification" | "structured_prediction" | "pii_detection"): void {
  const allowed = nvidiaFreeEndpoints
    .filter(model => model.integrationStatus === "specialist_api_integrated" && model.apiOperation === operation)
    .map(model => model.apiModelId)
    .filter((value): value is string => Boolean(value));
  if (!allowed.includes(modelId)) {
    throw new NvidiaSpecialistProviderError(
      "NVIDIA_SPECIALIST_MODEL_NOT_SUPPORTED",
      `This NVIDIA model does not have a verified ${operation} endpoint in SIDON's catalogue.`
    );
  }
}

export async function postNvidiaSpecialistJson(
  url: string,
  apiKey: string,
  body: Record<string, unknown>,
  fetcher: typeof fetch
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetcher(url, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(120_000),
      redirect: "error"
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_TIMEOUT", "NVIDIA's specialist model took too long to respond.");
    }
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "SIDON could not reach the NVIDIA specialist endpoint. Check the internet connection and try again.");
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_AUTHENTICATION_FAILED", "NVIDIA rejected the stored API key or this account does not have access to the selected model.");
    }
    if (response.status === 402) {
      throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_QUOTA_OR_ACCESS", "NVIDIA requires additional access or credits for this specialist endpoint.");
    }
    if (response.status === 429) {
      throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_RATE_LIMITED", "NVIDIA rate-limited this specialist request. Wait before trying again.");
    }
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", `NVIDIA's specialist endpoint returned HTTP ${response.status}.`);
  }

  if (!(response.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned an unexpected specialist response type.");
  }

  try {
    const text = await response.text();
    if (Buffer.byteLength(text, "utf8") > MAX_RESPONSE_BYTES) {
      throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA's specialist response exceeded the allowed size.");
    }
    return JSON.parse(text) as unknown;
  } catch (error) {
    if (error instanceof NvidiaSpecialistProviderError) throw error;
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned an invalid specialist response.");
  }
}

export async function generateNvidiaEmbeddings(
  modelId: string,
  inputs: string[],
  inputType: "query" | "passage",
  apiKey: string,
  fetcher: typeof fetch = fetch
): Promise<{ provider: "nvidia-nim"; model: string; inputType: "query" | "passage"; dimensions: number; embeddings: number[][]; completedAt: string }> {
  assertNvidiaSpecialistModel(modelId, "embeddings");
  validateNvidiaApiKey(apiKey);
  if (
    inputs.length < 1 || inputs.length > 64 ||
    inputs.some(input => !input.trim() || input.length > 40_000) ||
    inputs.reduce((total, input) => total + input.length, 0) > 120_000
  ) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "Provide between 1 and 64 non-empty text inputs within the 120,000-character batch limit.");
  }

  const body = await postNvidiaSpecialistJson(EMBEDDING_URL, apiKey, {
    model: modelId,
    input: inputs,
    input_type: inputType,
    encoding_format: "float",
    embedding_type: "float",
    truncate: "END"
  }, fetcher);
  const parsed = embeddingResponseSchema.safeParse(body);
  if (!parsed.success || parsed.data.data.length !== inputs.length) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned an incomplete embeddings response.");
  }
  const sorted = [...parsed.data.data].sort((a, b) => a.index - b.index);
  if (sorted.some((item, index) => item.index !== index)) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned inconsistent embedding indexes.");
  }
  const dimensions = sorted[0]?.embedding.length ?? 0;
  if (!dimensions || sorted.some(item => item.embedding.length !== dimensions)) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned embeddings with inconsistent dimensions.");
  }
  return {
    provider: "nvidia-nim",
    model: modelId,
    inputType,
    dimensions,
    embeddings: sorted.map(item => item.embedding),
    completedAt: new Date().toISOString()
  };
}

export async function rerankNvidiaPassages(
  modelId: string,
  query: string,
  passages: string[],
  apiKey: string,
  fetcher: typeof fetch = fetch
): Promise<{ provider: "nvidia-nim"; model: string; rankings: Array<{ index: number; logit: number }>; completedAt: string }> {
  assertSpecialistModel(modelId, "reranking");
  validateApiKey(apiKey);
  if (!query.trim() || query.length > 16_000 || passages.length < 1 || passages.length > 128 ||
      passages.some(passage => !passage.trim() || passage.length > 40_000) ||
      passages.reduce((total, passage) => total + passage.length, query.length) > 160_000) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "Provide a query and between 1 and 128 non-empty passages within the 160,000-character batch limit.");
  }

  const rerankUrl = modelId === "nvidia/nemotron-3.5-rerank-1b" ? RERANK_1B_URL : RERANK_8B_URL;
  const body = await postNvidiaSpecialistJson(rerankUrl, apiKey, {
    model: modelId,
    query: { text: query },
    passages: passages.map(text => ({ text })),
    truncate: "END"
  }, fetcher);
  const parsed = rerankResponseSchema.safeParse(body);
  if (!parsed.success || parsed.data.rankings.length !== passages.length ||
      parsed.data.rankings.some(item => item.index >= passages.length)) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned incomplete or invalid passage rankings.");
  }
  return {
    provider: "nvidia-nim",
    model: modelId,
    rankings: [...parsed.data.rankings].sort((a, b) => b.logit - a.logit),
    completedAt: new Date().toISOString()
  };
}


function codePointOffsetToUtf16Index(value: string, offset: number): number {
  if (!Number.isInteger(offset) || offset < 0) return -1;
  let codePoints = 0;
  let utf16Index = 0;
  for (const character of value) {
    if (codePoints === offset) return utf16Index;
    codePoints += 1;
    utf16Index += character.length;
  }
  return codePoints === offset ? utf16Index : -1;
}

const GLINER2_PII_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
const glinerChatResponseSchema = z.object({
  choices: z.array(z.object({
    message: z.object({ content: z.string().min(1).max(200_000) }).passthrough()
  }).passthrough()).min(1).max(1)
}).passthrough();
const glinerExtractionSchema = z.object({
  entities: z.record(z.string(), z.array(z.object({
    text: z.string().min(1).max(16_384),
    start: z.number().int().min(0),
    end: z.number().int().min(1),
    confidence: z.number().finite().min(0).max(1)
  }).passthrough()))
}).passthrough();

export async function detectNvidiaPii(
  text: string,
  labels: readonly (typeof nvidiaPiiLabels)[number][],
  threshold: number,
  apiKey: string,
  fetcher: typeof fetch = fetch
): Promise<NvidiaPiiDetectionResult> {
  const modelId = "fastino/gliner2-pii";
  assertNvidiaSpecialistModel(modelId, "pii_detection");
  validateNvidiaApiKey(apiKey);
  if (!text.trim() || text.length > 16_384 || labels.length < 1 || labels.length > 42 ||
      new Set(labels).size !== labels.length || !Number.isFinite(threshold) || threshold < 0.01 || threshold > 1 ||
      labels.some(label => !nvidiaPiiLabels.includes(label))) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "The PII text, labels or confidence threshold is outside the supported limits.");
  }

  const response = await postNvidiaSpecialistJson(GLINER2_PII_URL, apiKey, {
    model: modelId,
    messages: [{ role: "user", content: text }],
    labels,
    threshold,
    chunk_length: 384,
    overlap: 128,
    include_confidence: true,
    include_spans: true,
    flat_ner: true,
    batch_size: 8,
    stream: false
  }, fetcher);
  const chat = glinerChatResponseSchema.safeParse(response);
  if (!chat.success) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned an invalid GLiNER2 response envelope.");
  }
  let decoded: unknown;
  try {
    decoded = JSON.parse(chat.data.choices[0]!.message.content);
  } catch {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned an unreadable GLiNER2 extraction result.");
  }
  const extraction = glinerExtractionSchema.safeParse(decoded);
  if (!extraction.success) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned malformed PII entity spans.");
  }

  const allowed = new Set<string>(labels);
  const entities = Object.entries(extraction.data.entities).flatMap(([label, values]) => {
    if (!allowed.has(label)) {
      throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned an entity label that was not requested.");
    }
    return values.map(value => {
      const codePoints = Array.from(text);
      if (value.end <= value.start || value.end > codePoints.length || codePoints.slice(value.start, value.end).join("") !== value.text) {
        throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned PII offsets that do not match the submitted text.");
      }
      return {
        label: label as (typeof nvidiaPiiLabels)[number],
        text: value.text,
        start: value.start,
        end: value.end,
        confidence: value.confidence
      };
    });
  }).sort((a, b) => a.start - b.start || a.end - b.end || a.label.localeCompare(b.label));

  for (let index = 1; index < entities.length; index++) {
    if (entities[index]!.start < entities[index - 1]!.end) {
      throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned overlapping PII spans despite non-overlapping extraction mode.");
    }
  }

  let redactedText = text;
  for (const entity of [...entities].reverse()) {
    const start = codePointOffsetToUtf16Index(text, entity.start);
    const end = codePointOffsetToUtf16Index(text, entity.end);
    if (start < 0 || end < 0) {
      throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned PII offsets outside the submitted text.");
    }
    redactedText = redactedText.slice(0, start) + `[${entity.label.toUpperCase()}]` + redactedText.slice(end);
  }

  return {
    provider: "nvidia-nim",
    modelId,
    entities,
    redactedText,
    completedAt: new Date().toISOString()
  };
}
