import { z } from "zod";
import { nvidiaFreeEndpoints, type NvidiaContentSafetyResult } from "@sidon/contracts";

const EMBEDDING_URL = "https://integrate.api.nvidia.com/v1/embeddings";
const RERANK_URL = "https://ai.api.nvidia.com/v1/retrieval/nvidia/nemotron-3.5-rerank-8b/reranking";
const CONTENT_SAFETY_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
const CONTENT_SAFETY_MODEL = "nvidia/nemotron-3-5-content-safety";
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
    readonly code: "NVIDIA_SPECIALIST_MODEL_NOT_SUPPORTED" | "NVIDIA_SPECIALIST_CREDENTIAL_INVALID" | "NVIDIA_SPECIALIST_AUTHENTICATION_FAILED" | "NVIDIA_SPECIALIST_QUOTA_OR_ACCESS" | "NVIDIA_SPECIALIST_RATE_LIMITED" | "NVIDIA_SPECIALIST_REQUEST_FAILED" | "NVIDIA_SPECIALIST_REQUEST_TIMEOUT" | "NVIDIA_SPECIALIST_INVALID_RESPONSE",
    message: string
  ) {
    super(message);
    this.name = "NvidiaSpecialistProviderError";
  }
}

function validateApiKey(apiKey: string): void {
  if (
    apiKey.length < 24 ||
    apiKey.length > 512 ||
    !apiKey.startsWith("nvapi-") ||
    !/^[A-Za-z0-9_-]+$/.test(apiKey)
  ) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_CREDENTIAL_INVALID", "SIDON could not validate the stored NVIDIA API credential.");
  }
}

function assertSpecialistModel(modelId: string, operation: "embeddings" | "reranking" | "safety_classification"): void {
  const allowed = nvidiaFreeEndpoints
    .filter(model => (model.integrationStatus === "specialist_api_verified" || model.integrationStatus === "specialist_api_integrated") && model.apiOperation === operation)
    .map(model => model.apiModelId)
    .filter((value): value is string => Boolean(value));
  if (!allowed.includes(modelId)) {
    throw new NvidiaSpecialistProviderError(
      "NVIDIA_SPECIALIST_MODEL_NOT_SUPPORTED",
      `This NVIDIA model does not have a verified ${operation} endpoint in SIDON's catalogue.`
    );
  }
}

async function postJson(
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
  assertSpecialistModel(modelId, "embeddings");
  validateApiKey(apiKey);
  if (
    inputs.length < 1 || inputs.length > 64 ||
    inputs.some(input => !input.trim() || input.length > 40_000) ||
    inputs.reduce((total, input) => total + input.length, 0) > 120_000
  ) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "Provide between 1 and 64 non-empty text inputs within the 120,000-character batch limit.");
  }

  const body = await postJson(EMBEDDING_URL, apiKey, {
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

  const body = await postJson(RERANK_URL, apiKey, {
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


const contentSafetyResponseSchema = z.object({
  choices: z.array(z.object({
    message: z.object({ content: z.string().trim().min(1).max(4000) }).passthrough()
  }).passthrough()).min(1)
}).passthrough();

export async function classifyNvidiaContentSafety(
  prompt: string,
  responseText: string | undefined,
  apiKey: string,
  fetcher: typeof fetch = fetch
): Promise<NvidiaContentSafetyResult> {
  assertSpecialistModel(CONTENT_SAFETY_MODEL, "safety_classification");
  validateApiKey(apiKey);
  if (!prompt.trim() || prompt.length > 16_000 || (responseText !== undefined && (!responseText.trim() || responseText.length > 16_000))) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "Provide a non-empty prompt and an optional non-empty response within the 16,000-character limit.");
  }

  const messages: Array<{ role: "user" | "assistant"; content: string }> = [
    { role: "user", content: prompt },
    ...(responseText ? [{ role: "assistant" as const, content: responseText }] : [])
  ];
  const body = await postJson(CONTENT_SAFETY_URL, apiKey, {
    model: CONTENT_SAFETY_MODEL,
    messages,
    max_tokens: 512,
    temperature: 0.01,
    top_p: 0.95,
    stream: false,
    chat_template_kwargs: { request_categories: "/categories" }
  }, fetcher);
  const parsed = contentSafetyResponseSchema.safeParse(body);
  const rawText = parsed.success ? parsed.data.choices[0]?.message.content : undefined;
  const userSafety = rawText?.match(/User Safety:\s*(safe|unsafe)/i)?.[1]?.toLowerCase();
  const responseSafety = rawText?.match(/Response Safety:\s*(safe|unsafe)/i)?.[1]?.toLowerCase();
  const categoriesLine = rawText?.match(/Safety Categories:\s*([^\r\n]+)/i)?.[1];
  if (!rawText || (userSafety !== "safe" && userSafety !== "unsafe") ||
      (responseSafety !== undefined && responseSafety !== "safe" && responseSafety !== "unsafe")) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned a content-safety result that SIDON could not interpret.");
  }
  const safetyCategories = categoriesLine && !/^(none|n\/a|not applicable)$/i.test(categoriesLine.trim())
    ? categoriesLine.split(",").map(value => value.trim()).filter(Boolean).slice(0, 32)
    : [];

  return {
    provider: "nvidia-nim",
    modelId: CONTENT_SAFETY_MODEL,
    userSafety,
    ...(responseSafety ? { responseSafety } : {}),
    safetyCategories,
    rawText,
    completedAt: new Date().toISOString()
  };
}
