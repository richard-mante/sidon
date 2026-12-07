import { z } from "zod";
import {
  nvidiaFreeEndpoints,
  type NvidiaEmbeddingResult,
  type NvidiaRerankResult
} from "@sidon/contracts";

const NVIDIA_EMBEDDINGS_URL = "https://integrate.api.nvidia.com/v1/embeddings";
const NVIDIA_RERANK_URL = "https://ai.api.nvidia.com/v1/retrieval/nvidia/nemotron-3.5-rerank-8b/reranking";
const MAX_RESPONSE_BYTES = 4 * 1024 * 1024;

const embeddingResponseSchema = z.object({
  data: z.array(z.object({
    index: z.number().int().nonnegative(),
    embedding: z.array(z.number().finite()).min(128).max(4096)
  }).passthrough()).min(1).max(8)
}).passthrough();

const rerankResponseSchema = z.object({
  rankings: z.array(z.object({
    index: z.number().int().nonnegative(),
    logit: z.number().finite()
  }).strict()).min(1).max(48)
}).passthrough();

export class NvidiaRetrievalProviderError extends Error {
  constructor(
    readonly code: "NVIDIA_RETRIEVAL_MODEL_NOT_SUPPORTED" | "NVIDIA_RETRIEVAL_CREDENTIAL_INVALID" | "NVIDIA_RETRIEVAL_AUTHENTICATION_FAILED" | "NVIDIA_RETRIEVAL_QUOTA_OR_ACCESS" | "NVIDIA_RETRIEVAL_RATE_LIMITED" | "NVIDIA_RETRIEVAL_REQUEST_FAILED" | "NVIDIA_RETRIEVAL_REQUEST_TIMEOUT" | "NVIDIA_RETRIEVAL_INVALID_RESPONSE",
    message: string
  ) {
    super(message);
    this.name = "NvidiaRetrievalProviderError";
  }
}

function assertNvidiaKey(apiKey: string): void {
  if (apiKey.length < 24 || apiKey.length > 512 || !apiKey.startsWith("nvapi-") || !/^[A-Za-z0-9_-]+$/.test(apiKey)) {
    throw new NvidiaRetrievalProviderError("NVIDIA_RETRIEVAL_CREDENTIAL_INVALID", "SIDON could not validate the stored NVIDIA API credential.");
  }
}

function assertIntegratedModel(modelId: string, operation: "embeddings" | "reranking"): void {
  const model = nvidiaFreeEndpoints.find(entry =>
    entry.integrationStatus === "specialist_api_integrated" &&
    entry.apiOperation === operation &&
    entry.apiModelId === modelId
  );
  if (!model) {
    throw new NvidiaRetrievalProviderError("NVIDIA_RETRIEVAL_MODEL_NOT_SUPPORTED", "This NVIDIA model does not have an integrated retrieval adapter in SIDON.");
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
      throw new NvidiaRetrievalProviderError("NVIDIA_RETRIEVAL_REQUEST_TIMEOUT", "NVIDIA retrieval inference took too long. Try again later or use a local retrieval model.");
    }
    throw new NvidiaRetrievalProviderError("NVIDIA_RETRIEVAL_REQUEST_FAILED", "SIDON could not reach the NVIDIA retrieval endpoint.");
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new NvidiaRetrievalProviderError("NVIDIA_RETRIEVAL_AUTHENTICATION_FAILED", "NVIDIA rejected the stored API key or this model is not available to the account.");
    }
    if (response.status === 402) {
      throw new NvidiaRetrievalProviderError("NVIDIA_RETRIEVAL_QUOTA_OR_ACCESS", "NVIDIA requires additional access or credits for this retrieval model.");
    }
    if (response.status === 429) {
      throw new NvidiaRetrievalProviderError("NVIDIA_RETRIEVAL_RATE_LIMITED", "NVIDIA rate-limited this retrieval request. Wait before trying again.");
    }
    throw new NvidiaRetrievalProviderError("NVIDIA_RETRIEVAL_REQUEST_FAILED", `NVIDIA retrieval inference failed (HTTP ${response.status}).`);
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new NvidiaRetrievalProviderError("NVIDIA_RETRIEVAL_INVALID_RESPONSE", "NVIDIA returned an unexpected retrieval response type.");
  }

  try {
    const declaredLength = Number(response.headers.get("content-length") ?? 0);
    if (declaredLength > MAX_RESPONSE_BYTES) {
      throw new NvidiaRetrievalProviderError("NVIDIA_RETRIEVAL_INVALID_RESPONSE", "NVIDIA's retrieval response exceeded the allowed size.");
    }
    const reader = response.body?.getReader();
    if (!reader) {
      throw new NvidiaRetrievalProviderError("NVIDIA_RETRIEVAL_INVALID_RESPONSE", "NVIDIA returned an empty retrieval response.");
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
        throw new NvidiaRetrievalProviderError("NVIDIA_RETRIEVAL_INVALID_RESPONSE", "NVIDIA's retrieval response exceeded the allowed size.");
      }
      text += decoder.decode(chunk.value, { stream: true });
    }
    text += decoder.decode();
    return JSON.parse(text) as unknown;
  } catch (error) {
    if (error instanceof NvidiaRetrievalProviderError) throw error;
    throw new NvidiaRetrievalProviderError("NVIDIA_RETRIEVAL_INVALID_RESPONSE", "NVIDIA returned an invalid retrieval response.");
  }
}

export async function generateNvidiaEmbeddings(
  modelId: string,
  input: string[],
  inputType: "query" | "passage",
  apiKey: string,
  fetcher: typeof fetch = fetch
): Promise<NvidiaEmbeddingResult> {
  assertIntegratedModel(modelId, "embeddings");
  assertNvidiaKey(apiKey);
  if (input.length < 1 || input.length > 8 || input.some(value => !value.trim() || value.length > 10000)) {
    throw new NvidiaRetrievalProviderError("NVIDIA_RETRIEVAL_REQUEST_FAILED", "Embedding input is outside the supported size limits.");
  }

  const body = await postJson(NVIDIA_EMBEDDINGS_URL, apiKey, {
    model: modelId,
    input,
    input_type: inputType,
    modality: "text",
    encoding_format: "float",
    embedding_type: "float",
    truncate: "END"
  }, fetcher);
  const parsed = embeddingResponseSchema.safeParse(body);
  if (!parsed.success || parsed.data.data.length !== input.length) {
    throw new NvidiaRetrievalProviderError("NVIDIA_RETRIEVAL_INVALID_RESPONSE", "NVIDIA returned an incomplete embedding response.");
  }

  const expectedDimensions = modelId.endsWith("embed-1b") ? 2048 : 4096;
  const seen = new Set<number>();
  const embeddings = parsed.data.data.map(item => {
    if (item.index >= input.length || seen.has(item.index) || item.embedding.length !== expectedDimensions) {
      throw new NvidiaRetrievalProviderError("NVIDIA_RETRIEVAL_INVALID_RESPONSE", "NVIDIA returned an embedding with an unexpected index or dimension.");
    }
    seen.add(item.index);
    return { index: item.index, vector: item.embedding };
  }).sort((a, b) => a.index - b.index);

  return {
    provider: "nvidia-nim",
    modelId: modelId as NvidiaEmbeddingResult["modelId"],
    inputType,
    embeddings,
    completedAt: new Date().toISOString()
  };
}

export async function rerankNvidiaPassages(
  modelId: string,
  query: string,
  passages: string[],
  apiKey: string,
  fetcher: typeof fetch = fetch
): Promise<NvidiaRerankResult> {
  assertIntegratedModel(modelId, "reranking");
  assertNvidiaKey(apiKey);
  if (!query.trim() || query.length > 2000 || passages.length < 1 || passages.length > 48 || passages.some(value => !value.trim() || value.length > 4000)) {
    throw new NvidiaRetrievalProviderError("NVIDIA_RETRIEVAL_REQUEST_FAILED", "Reranking input is outside the supported size limits.");
  }

  const body = await postJson(NVIDIA_RERANK_URL, apiKey, {
    model: modelId,
    query: { text: query },
    passages: passages.map(text => ({ text })),
    truncate: "END"
  }, fetcher);
  const parsed = rerankResponseSchema.safeParse(body);
  if (!parsed.success || parsed.data.rankings.length !== passages.length) {
    throw new NvidiaRetrievalProviderError("NVIDIA_RETRIEVAL_INVALID_RESPONSE", "NVIDIA returned an incomplete reranking response.");
  }

  const seen = new Set<number>();
  const rankings = parsed.data.rankings.map(item => {
    if (item.index >= passages.length || seen.has(item.index)) {
      throw new NvidiaRetrievalProviderError("NVIDIA_RETRIEVAL_INVALID_RESPONSE", "NVIDIA returned a ranking with an unexpected or duplicate passage index.");
    }
    seen.add(item.index);
    return { index: item.index, logit: item.logit };
  }).sort((a, b) => b.logit - a.logit);

  return {
    provider: "nvidia-nim",
    modelId: modelId as NvidiaRerankResult["modelId"],
    rankings,
    completedAt: new Date().toISOString()
  };
}
