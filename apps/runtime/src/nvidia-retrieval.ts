import { z } from "zod";
import { nvidiaFreeEndpoints } from "@sidon/contracts";

const NVIDIA_EMBEDDINGS_URL = "https://integrate.api.nvidia.com/v1/embeddings";
const NVIDIA_RERANK_URL = "https://ai.api.nvidia.com/v1/retrieval/nvidia/nemotron-3.5-rerank-8b/reranking";
const MAX_RESPONSE_BYTES = 8 * 1024 * 1024;

const embeddingResponseSchema = z.object({
  data: z.array(z.object({
    index: z.number().int().nonnegative(),
    embedding: z.array(z.number().finite())
  })).min(1),
  model: z.string().optional(),
  usage: z.object({ prompt_tokens: z.number().optional(), total_tokens: z.number().optional() }).optional()
}).passthrough();

const rerankResponseSchema = z.object({
  rankings: z.array(z.object({
    index: z.number().int().nonnegative(),
    relevance_score: z.number().finite().optional(),
    logit: z.number().finite().optional()
  }).passthrough()).min(1)
}).passthrough();

export class NvidiaRetrievalError extends Error {
  constructor(
    readonly code: "NVIDIA_RETRIEVAL_MODEL_NOT_SUPPORTED" | "NVIDIA_CREDENTIAL_INVALID" | "NVIDIA_AUTHENTICATION_FAILED" | "NVIDIA_QUOTA_OR_ACCESS" | "NVIDIA_RATE_LIMITED" | "NVIDIA_REQUEST_FAILED" | "NVIDIA_REQUEST_TIMEOUT" | "NVIDIA_INVALID_RESPONSE",
    message: string
  ) {
    super(message);
    this.name = "NvidiaRetrievalError";
  }
}

function validateKey(apiKey: string): void {
  if (apiKey.length < 24 || apiKey.length > 512 || !apiKey.startsWith("nvapi-") || !/^[A-Za-z0-9_-]+$/.test(apiKey)) {
    throw new NvidiaRetrievalError("NVIDIA_CREDENTIAL_INVALID", "SIDON could not validate the stored NVIDIA API credential.");
  }
}

async function postNvidia(url: string, body: Record<string, unknown>, apiKey: string, fetcher: typeof fetch): Promise<unknown> {
  validateKey(apiKey);
  let response: Response;
  try {
    response = await fetcher(url, {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json", authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(120_000),
      redirect: "error"
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new NvidiaRetrievalError("NVIDIA_REQUEST_TIMEOUT", "NVIDIA took too long to process this retrieval request.");
    }
    throw new NvidiaRetrievalError("NVIDIA_REQUEST_FAILED", "SIDON could not reach the NVIDIA retrieval endpoint. Check the internet connection and try again.");
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new NvidiaRetrievalError("NVIDIA_AUTHENTICATION_FAILED", "NVIDIA rejected the stored API key or this endpoint is not available to the account.");
    }
    if (response.status === 402) {
      throw new NvidiaRetrievalError("NVIDIA_QUOTA_OR_ACCESS", "NVIDIA requires additional access or credits for this retrieval endpoint.");
    }
    if (response.status === 429) {
      throw new NvidiaRetrievalError("NVIDIA_RATE_LIMITED", "NVIDIA rate-limited this retrieval request. Wait before trying again.");
    }
    throw new NvidiaRetrievalError("NVIDIA_REQUEST_FAILED", `NVIDIA retrieval could not complete the request (HTTP ${response.status}).`);
  }
  if (!(response.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) {
    throw new NvidiaRetrievalError("NVIDIA_INVALID_RESPONSE", "NVIDIA returned an unexpected retrieval response type.");
  }
  try {
    const text = await response.text();
    if (Buffer.byteLength(text, "utf8") > MAX_RESPONSE_BYTES) {
      throw new NvidiaRetrievalError("NVIDIA_INVALID_RESPONSE", "NVIDIA's retrieval response exceeded the allowed size.");
    }
    return JSON.parse(text) as unknown;
  } catch (error) {
    if (error instanceof NvidiaRetrievalError) throw error;
    throw new NvidiaRetrievalError("NVIDIA_INVALID_RESPONSE", "NVIDIA returned an invalid retrieval response.");
  }
}

function assertVerifiedModel(modelId: string, operation: "embeddings" | "reranking"): void {
  const allowed = nvidiaFreeEndpoints.some(model =>
    model.apiModelId === modelId &&
    model.integrationStatus === "specialist_api_verified" &&
    model.apiOperation === operation
  );
  if (!allowed) {
    throw new NvidiaRetrievalError("NVIDIA_RETRIEVAL_MODEL_NOT_SUPPORTED", "This model does not have a verified NVIDIA retrieval endpoint in SIDON's catalogue.");
  }
}

export async function generateNvidiaEmbeddings(
  modelId: string,
  inputs: string[],
  inputType: "passage" | "query",
  apiKey: string,
  fetcher: typeof fetch = fetch
): Promise<{ provider: "nvidia-nim"; model: string; embeddings: number[][]; completedAt: string }> {
  assertVerifiedModel(modelId, "embeddings");
  if (inputs.length < 1 || inputs.length > 64 || inputs.some(input => !input.trim() || input.length > 12000)) {
    throw new NvidiaRetrievalError("NVIDIA_REQUEST_FAILED", "Embedding input is empty or exceeds SIDON's supported batch limits.");
  }
  if (inputType === "query" && inputs.length !== 1) {
    throw new NvidiaRetrievalError("NVIDIA_REQUEST_FAILED", "Query embedding mode accepts exactly one query.");
  }
  const body = await postNvidia(NVIDIA_EMBEDDINGS_URL, {
    model: modelId,
    input: inputs,
    input_type: inputType,
    encoding_format: "float",
    embedding_type: "float",
    truncate: "END"
  }, apiKey, fetcher);
  const parsed = embeddingResponseSchema.safeParse(body);
  if (!parsed.success || parsed.data.data.length !== inputs.length) {
    throw new NvidiaRetrievalError("NVIDIA_INVALID_RESPONSE", "NVIDIA returned an incomplete embedding batch.");
  }
  const ordered = [...parsed.data.data].sort((a, b) => a.index - b.index);
  if (ordered.some((item, index) => item.index !== index || item.embedding.length === 0) ||
      ordered.some(item => item.embedding.length !== ordered[0]?.embedding.length)) {
    throw new NvidiaRetrievalError("NVIDIA_INVALID_RESPONSE", "NVIDIA returned malformed or inconsistent embedding vectors.");
  }
  return {
    provider: "nvidia-nim",
    model: modelId,
    embeddings: ordered.map(item => item.embedding),
    completedAt: new Date().toISOString()
  };
}

export async function rerankNvidiaPassages(
  modelId: string,
  query: string,
  passages: string[],
  apiKey: string,
  fetcher: typeof fetch = fetch
): Promise<{ provider: "nvidia-nim"; model: string; rankings: Array<{ index: number; relevanceScore?: number; logit?: number }>; completedAt: string }> {
  assertVerifiedModel(modelId, "reranking");
  if (!query.trim() || query.length > 8000 || passages.length < 1 || passages.length > 512 ||
      passages.some(passage => !passage.trim() || passage.length > 12000)) {
    throw new NvidiaRetrievalError("NVIDIA_REQUEST_FAILED", "The reranking query or passage list is outside SIDON's supported limits.");
  }
  const body = await postNvidia(NVIDIA_RERANK_URL, {
    model: modelId,
    query: { text: query },
    passages: passages.map(text => ({ text })),
    truncate: "END"
  }, apiKey, fetcher);
  const parsed = rerankResponseSchema.safeParse(body);
  if (!parsed.success || parsed.data.rankings.length !== passages.length ||
      parsed.data.rankings.some(item => item.index >= passages.length) ||
      new Set(parsed.data.rankings.map(item => item.index)).size !== passages.length) {
    throw new NvidiaRetrievalError("NVIDIA_INVALID_RESPONSE", "NVIDIA returned an incomplete or malformed reranking result.");
  }
  return {
    provider: "nvidia-nim",
    model: modelId,
    rankings: [...parsed.data.rankings]
      .sort((a, b) => (b.relevance_score ?? b.logit ?? 0) - (a.relevance_score ?? a.logit ?? 0))
      .map(item => ({
        index: item.index,
        ...(item.relevance_score !== undefined ? { relevanceScore: item.relevance_score } : {}),
        ...(item.logit !== undefined ? { logit: item.logit } : {})
      })),
    completedAt: new Date().toISOString()
  };
}
