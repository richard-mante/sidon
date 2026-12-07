import { z } from "zod";
import { nvidiaFreeEndpoints, nvidiaPiiLabelSchema } from "@sidon/contracts";

const EMBEDDING_URL = "https://integrate.api.nvidia.com/v1/embeddings";
const RERANK_1B_URL = "https://ai.api.nvidia.com/v1/retrieval/nvidia/nemotron-3.5-rerank-1b/reranking";
const RERANK_8B_URL = "https://ai.api.nvidia.com/v1/retrieval/nvidia/nemotron-3.5-rerank-8b/reranking";
const PII_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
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

export function assertNvidiaSpecialistModel(modelId: string, operation: "embeddings" | "reranking" | "document_parsing" | "vision" | "safety_classification" | "structured_prediction" | "pii_detection" | "scientific_design"): void {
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
    const declaredLength = Number(response.headers.get("content-length") ?? 0);
    if (declaredLength > MAX_RESPONSE_BYTES) {
      throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA's specialist response exceeded the allowed size.");
    }
    const reader = response.body?.getReader();
    if (!reader) {
      throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned an empty specialist response.");
    }
    const decoder = new TextDecoder();
    let text = "";
    let receivedBytes = 0;
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      receivedBytes += chunk.value.byteLength;
      if (receivedBytes > MAX_RESPONSE_BYTES) {
        await reader.cancel();
        throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA's specialist response exceeded the allowed size.");
      }
      text += decoder.decode(chunk.value, { stream: true });
    }
    text += decoder.decode();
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
  const expectedDimensions = modelId === "nvidia/nemotron-3.5-embed-1b" ? 2048 : 4096;
  if (dimensions !== expectedDimensions || sorted.some(item => item.embedding.length !== expectedDimensions)) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned embeddings with a dimension that does not match the selected model.");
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


const piiCompletionSchema = z.object({
  model: z.string(),
  choices: z.array(z.object({
    message: z.object({ role: z.string(), content: z.string() }).passthrough()
  }).passthrough()).min(1).max(1)
}).passthrough();

const piiExtractionSchema = z.object({
  entities: z.array(z.object({
    text: z.string().min(1).max(16_384),
    label: z.string().min(1).max(64),
    start: z.number().int().nonnegative(),
    end: z.number().int().positive(),
    score: z.number().min(0).max(1)
  }).strict()).max(512)
}).passthrough();

function codePointOffsetToUtf16Offset(text: string, offset: number): number | null {
  if (!Number.isInteger(offset) || offset < 0) return null;
  let codePointIndex = 0;
  let utf16Index = 0;
  for (const character of text) {
    if (codePointIndex === offset) return utf16Index;
    codePointIndex += 1;
    utf16Index += character.length;
  }
  return codePointIndex === offset ? utf16Index : null;
}

export async function detectNvidiaPii(
  modelId: string,
  text: string,
  labels: string[],
  options: { threshold: number; chunkLength: number; overlap: number; flatNer: boolean; batchSize: number },
  apiKey: string,
  fetcher: typeof fetch = fetch
): Promise<{
  provider: "nvidia-nim";
  model: string;
  entities: Array<{ text: string; label: string; start: number; end: number; score: number }>;
  threshold: number;
  flatNer: boolean;
  redactionApplied: false;
  completedAt: string;
}> {
  assertNvidiaSpecialistModel(modelId, "pii_detection");
  validateNvidiaApiKey(apiKey);
  if (
    Array.from(text).length < 1 ||
    Array.from(text).length > 16_384 ||
    Buffer.byteLength(text, "utf8") > 262_144 ||
    labels.length < 1 ||
    labels.length > 42 ||
    labels.some(label => !nvidiaPiiLabelSchema.safeParse(label).success) ||
    new Set(labels).size !== labels.length ||
    !Number.isFinite(options.threshold) || options.threshold < 0.01 || options.threshold > 1 ||
    !Number.isInteger(options.chunkLength) || options.chunkLength < 64 || options.chunkLength > 2048 ||
    !Number.isInteger(options.overlap) || options.overlap < 0 || options.overlap >= options.chunkLength ||
    !Number.isInteger(options.batchSize) || options.batchSize < 1 || options.batchSize > 16
  ) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "The PII detection request is outside NVIDIA's documented input, label or chunk limits.");
  }

  const requestBody = {
    model: modelId,
    messages: [{ role: "user", content: text }],
    labels,
    threshold: options.threshold,
    chunk_length: options.chunkLength,
    overlap: options.overlap,
    flat_ner: options.flatNer,
    batch_size: options.batchSize,
    stream: false
  };
  if (Buffer.byteLength(JSON.stringify(requestBody), "utf8") > 262_144) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "The PII detection request exceeds NVIDIA's 256 KiB request limit.");
  }

  const response = await postNvidiaSpecialistJson(PII_URL, apiKey, requestBody, fetcher);
  const completion = piiCompletionSchema.safeParse(response);
  if (!completion.success || completion.data.model !== modelId || completion.data.choices[0]!.message.role !== "assistant") {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned an invalid or mismatched PII detection completion.");
  }

  let extractionBody: unknown;
  try {
    extractionBody = JSON.parse(completion.data.choices[0]!.message.content);
  } catch {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned invalid JSON for the PII extraction result.");
  }
  const extraction = piiExtractionSchema.safeParse(extractionBody);
  if (!extraction.success) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned malformed PII entities.");
  }

  const requestedLabels = new Set(labels);
  const codePointLength = Array.from(text).length;
  const entities = extraction.data.entities.map(entity => {
    const start = codePointOffsetToUtf16Offset(text, entity.start);
    const end = codePointOffsetToUtf16Offset(text, entity.end);
    if (
      entity.end <= entity.start ||
      entity.end > codePointLength ||
      start === null ||
      end === null ||
      text.slice(start, end) !== entity.text ||
      !requestedLabels.has(entity.label)
    ) {
      throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned a PII span that does not match the submitted text or requested labels.");
    }
    // Convert Python/code-point offsets into UTF-16 offsets so JS consumers can safely use String.slice().
    return { ...entity, start, end };
  }).sort((a, b) => a.start - b.start || a.end - b.end || a.label.localeCompare(b.label));

  return {
    provider: "nvidia-nim",
    model: modelId,
    entities,
    threshold: options.threshold,
    flatNer: options.flatNer,
    redactionApplied: false,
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
  assertNvidiaSpecialistModel(modelId, "reranking");
  validateNvidiaApiKey(apiKey);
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
