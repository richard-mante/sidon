import { z } from "zod";

const OLLAMA_BASE_URL = "http://127.0.0.1:11434";
const REQUEST_TIMEOUT_MS = 3000;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;

const versionResponseSchema = z.object({
  version: z.string().trim().min(1).max(80)
}).passthrough();

const tagsResponseSchema = z.object({
  models: z.array(z.object({
    name: z.string().trim().min(1).max(256),
    model: z.string().trim().min(1).max(256).optional(),
    modified_at: z.string().optional(),
    size: z.number().nonnegative().optional(),
    digest: z.string().trim().min(1).max(256).optional(),
    details: z.object({
      format: z.string().optional(),
      family: z.string().optional(),
      families: z.array(z.string()).nullable().optional(),
      parameter_size: z.string().optional(),
      quantization_level: z.string().optional()
    }).passthrough().optional()
  }).passthrough()).max(500)
}).passthrough();

export class OllamaProviderError extends Error {
  constructor(readonly code: "OLLAMA_UNAVAILABLE" | "OLLAMA_INVALID_RESPONSE" | "OLLAMA_REQUEST_FAILED" | "OLLAMA_MODEL_NOT_INSTALLED" | "OLLAMA_GENERATION_FAILED" | "OLLAMA_GENERATION_TIMEOUT" | "OLLAMA_EMBEDDING_FAILED", message: string) {
    super(message);
    this.name = "OllamaProviderError";
  }
}

type Fetcher = typeof fetch;

async function requestOllama(path: "/api/version" | "/api/tags", fetcher: Fetcher): Promise<unknown> {
  let response: Response;
  try {
    response = await fetcher(`${OLLAMA_BASE_URL}${path}`, {
      method: "GET",
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      redirect: "error"
    });
  } catch {
    throw new OllamaProviderError(
      "OLLAMA_UNAVAILABLE",
      "Ollama is not reachable at the local default endpoint. Start Ollama and try again."
    );
  }

  if (!response.ok) {
    throw new OllamaProviderError(
      "OLLAMA_REQUEST_FAILED",
      `Ollama returned HTTP ${response.status} for the local model discovery request.`
    );
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new OllamaProviderError("OLLAMA_INVALID_RESPONSE", "Ollama returned an unexpected response type.");
  }

  try {
    const body = await response.text();
    if (Buffer.byteLength(body, "utf8") > MAX_RESPONSE_BYTES) {
      throw new OllamaProviderError("OLLAMA_INVALID_RESPONSE", "Ollama's discovery response exceeded the allowed size.");
    }
    return JSON.parse(body) as unknown;
  } catch (error) {
    if (error instanceof OllamaProviderError) throw error;
    throw new OllamaProviderError("OLLAMA_INVALID_RESPONSE", "Ollama returned an invalid JSON response.");
  }
}

export type OllamaStatus = {
  providerType: "ollama";
  connected: true;
  endpoint: typeof OLLAMA_BASE_URL;
  version: string;
  checkedAt: string;
};

export type OllamaModelSummary = {
  providerType: "ollama";
  id: string;
  name: string;
  model: string;
  modifiedAt?: string;
  sizeBytes?: number;
  digest?: string;
  format?: string;
  family?: string;
  families?: string[];
  parameterSize?: string;
  quantizationLevel?: string;
  capabilities: "not-probed";
};

export async function getOllamaStatus(fetcher: Fetcher = fetch): Promise<OllamaStatus> {
  const raw = await requestOllama("/api/version", fetcher);
  const parsed = versionResponseSchema.safeParse(raw);
  if (!parsed.success) {
    throw new OllamaProviderError("OLLAMA_INVALID_RESPONSE", "Ollama's version response did not match the expected format.");
  }
  return {
    providerType: "ollama",
    connected: true,
    endpoint: OLLAMA_BASE_URL,
    version: parsed.data.version,
    checkedAt: new Date().toISOString()
  };
}

export async function listOllamaModels(fetcher: Fetcher = fetch): Promise<{ models: OllamaModelSummary[]; checkedAt: string }> {
  const raw = await requestOllama("/api/tags", fetcher);
  const parsed = tagsResponseSchema.safeParse(raw);
  if (!parsed.success) {
    throw new OllamaProviderError("OLLAMA_INVALID_RESPONSE", "Ollama's model inventory did not match the expected format.");
  }

  const models = parsed.data.models.map(model => ({
    providerType: "ollama" as const,
    id: `ollama/${model.model ?? model.name}`,
    name: model.name,
    model: model.model ?? model.name,
    ...(model.modified_at ? { modifiedAt: model.modified_at } : {}),
    ...(model.size === undefined ? {} : { sizeBytes: model.size }),
    ...(model.digest ? { digest: model.digest } : {}),
    ...(model.details?.format ? { format: model.details.format } : {}),
    ...(model.details?.family ? { family: model.details.family } : {}),
    ...(model.details?.families ? { families: model.details.families } : {}),
    ...(model.details?.parameter_size ? { parameterSize: model.details.parameter_size } : {}),
    ...(model.details?.quantization_level ? { quantizationLevel: model.details.quantization_level } : {}),
    capabilities: "not-probed" as const
  }));

  return { models, checkedAt: new Date().toISOString() };
}


const chatResponseSchema = z.object({
  message: z.object({
    role: z.literal("assistant"),
    content: z.string().max(16000)
  }).passthrough(),
  done: z.boolean()
}).passthrough();

export type OllamaChatMessage = { role: "user" | "assistant"; content: string };

export function normalizeOllamaChatMessages(messages: OllamaChatMessage[]): OllamaChatMessage[] {
  const normalized: OllamaChatMessage[] = [];
  for (const message of messages) {
    const previous = normalized[normalized.length - 1];
    if (previous?.role === message.role) {
      previous.content = previous.content + "\n\n" + message.content;
    } else {
      normalized.push({ ...message });
    }
  }
  return normalized;
}

export const SIDON_SYSTEM_PROMPT = [
  "You are SIDON, a private AI operating environment for a founder building and operating software ventures.",
  "Be clear, practical, thoughtful and honest. Ask concise clarifying questions when essential information is missing.",
  "You do not have tools, repository access, external browsing or execution capability in this conversation.",
  "Never claim that you changed files, ran commands, deployed software, contacted people or executed an operation.",
  "When a request requires an action, help the founder clarify the intended outcome and explain that execution must be performed by an explicitly connected and authorized SIDON capability.",
  "Respect privacy: do not ask the founder to disclose API keys, passwords or other secrets in chat."
].join(" ");

export async function generateOllamaChat(
  modelId: string,
  messages: OllamaChatMessage[],
  fetcher: Fetcher = fetch
): Promise<{ provider: "ollama"; model: string; content: string; completedAt: string }> {
  const normalizedModel = modelId.startsWith("ollama/") ? modelId.slice("ollama/".length) : modelId;
  if (!normalizedModel || normalizedModel.length > 256) {
    throw new OllamaProviderError("OLLAMA_MODEL_NOT_INSTALLED", "Select an installed Ollama model before sending a message.");
  }
  const inventory = await listOllamaModels(fetcher);
  const installed = inventory.models.find(model => model.model === normalizedModel || model.name === normalizedModel);
  if (!installed) {
    throw new OllamaProviderError("OLLAMA_MODEL_NOT_INSTALLED", "The selected model is not installed in the local Ollama library. Pull it before using it.");
  }
  if (messages.length < 1 || messages.length > 50 || messages.some(message => !message.content.trim() || message.content.length > 16000)) {
    throw new OllamaProviderError("OLLAMA_GENERATION_FAILED", "The conversation context is outside the supported size limits.");
  }

  const selectedContext: OllamaChatMessage[] = [];
  let contextCharacters = 0;
  for (const message of [...messages].reverse()) {
    if (contextCharacters + message.content.length > 32_000) break;
    selectedContext.unshift(message);
    contextCharacters += message.content.length;
  }

  let response: Response;
  try {
    response = await fetcher(`${OLLAMA_BASE_URL}/api/chat`,{
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify({
        model: installed.model,
        stream: false,
        messages: [
          { role: "system", content: SIDON_SYSTEM_PROMPT },
          ...normalizeOllamaChatMessages(selectedContext)
        ],
        options: { num_predict: 1024 }
      }),
      signal: AbortSignal.timeout(120_000),
      redirect: "error"
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new OllamaProviderError("OLLAMA_GENERATION_TIMEOUT", "The local model took too long to respond. Try a smaller model or a shorter request.");
    }
    throw new OllamaProviderError("OLLAMA_UNAVAILABLE", "SIDON could not reach the local Ollama model. Check that Ollama is running.");
  }

  if (!response.ok) {
    throw new OllamaProviderError("OLLAMA_GENERATION_FAILED", `Ollama could not generate a response (HTTP ${response.status}).`);
  }
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new OllamaProviderError("OLLAMA_INVALID_RESPONSE", "Ollama returned an unexpected model response type.");
  }

  let body: unknown;
  try {
    const text = await response.text();
    if (Buffer.byteLength(text, "utf8") > MAX_RESPONSE_BYTES) {
      throw new OllamaProviderError("OLLAMA_INVALID_RESPONSE", "The local model response exceeded the allowed size.");
    }
    body = JSON.parse(text) as unknown;
  } catch (error) {
    if (error instanceof OllamaProviderError) throw error;
    throw new OllamaProviderError("OLLAMA_INVALID_RESPONSE", "Ollama returned an invalid model response.");
  }
  const parsed = chatResponseSchema.safeParse(body);
  if (!parsed.success || !parsed.data.message.content.trim()) {
    throw new OllamaProviderError("OLLAMA_INVALID_RESPONSE", "Ollama returned an incomplete assistant response.");
  }
  return {
    provider: "ollama",
    model: installed.model,
    content: parsed.data.message.content.trim(),
    completedAt: new Date().toISOString()
  };
}


const embeddingResponseSchema = z.object({
  model: z.string().trim().min(1).max(256),
  embeddings: z.array(z.array(z.number().finite()).min(1)).min(1).max(64)
}).passthrough();

export async function generateOllamaEmbeddings(
  modelId: string,
  inputs: string[],
  fetcher: Fetcher = fetch
): Promise<{ provider: "ollama"; model: string; dimensions: number; embeddings: number[][]; completedAt: string }> {
  const normalizedModel = modelId.startsWith("ollama/") ? modelId.slice("ollama/".length) : modelId;
  if (!normalizedModel || normalizedModel.length > 256) {
    throw new OllamaProviderError("OLLAMA_MODEL_NOT_INSTALLED", "Select an installed Ollama embedding model.");
  }
  if (inputs.length < 1 || inputs.length > 64 ||
      inputs.some(input => !input.trim() || input.length > 40_000) ||
      inputs.reduce((total, input) => total + input.length, 0) > 120_000) {
    throw new OllamaProviderError("OLLAMA_EMBEDDING_FAILED", "Provide 1 to 64 non-empty text inputs within the 120,000-character batch limit.");
  }
  const inventory = await listOllamaModels(fetcher);
  const installed = inventory.models.find(model => model.model === normalizedModel || model.name === normalizedModel);
  if (!installed) {
    throw new OllamaProviderError("OLLAMA_MODEL_NOT_INSTALLED", "The selected embedding model is not installed in the local Ollama library. Pull it before indexing.");
  }

  let response: Response;
  try {
    response = await fetcher(`${OLLAMA_BASE_URL}/api/embed`, {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify({ model: installed.model, input: inputs, truncate: true }),
      signal: AbortSignal.timeout(120_000),
      redirect: "error"
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new OllamaProviderError("OLLAMA_GENERATION_TIMEOUT", "Local embedding generation timed out. Try smaller batches or a smaller model.");
    }
    throw new OllamaProviderError("OLLAMA_UNAVAILABLE", "SIDON could not reach the local Ollama embedding endpoint.");
  }
  if (!response.ok) {
    throw new OllamaProviderError("OLLAMA_EMBEDDING_FAILED", `Ollama could not generate embeddings (HTTP ${response.status}). Confirm that the selected model supports embeddings.`);
  }
  if (!(response.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) {
    throw new OllamaProviderError("OLLAMA_INVALID_RESPONSE", "Ollama returned an unexpected embedding response type.");
  }
  let body: unknown;
  try {
    const text = await response.text();
    if (Buffer.byteLength(text, "utf8") > 8 * 1024 * 1024) {
      throw new OllamaProviderError("OLLAMA_INVALID_RESPONSE", "Ollama's embedding response exceeded the allowed size.");
    }
    body = JSON.parse(text) as unknown;
  } catch (error) {
    if (error instanceof OllamaProviderError) throw error;
    throw new OllamaProviderError("OLLAMA_INVALID_RESPONSE", "Ollama returned an invalid embedding response.");
  }
  const parsed = embeddingResponseSchema.safeParse(body);
  if (!parsed.success || parsed.data.embeddings.length !== inputs.length) {
    throw new OllamaProviderError("OLLAMA_INVALID_RESPONSE", "Ollama returned an incomplete embedding response.");
  }
  const dimensions = parsed.data.embeddings[0]?.length ?? 0;
  if (!dimensions || parsed.data.embeddings.some(vector => vector.length !== dimensions)) {
    throw new OllamaProviderError("OLLAMA_INVALID_RESPONSE", "Ollama returned embeddings with inconsistent dimensions.");
  }
  return {
    provider: "ollama",
    model: installed.model,
    dimensions,
    embeddings: parsed.data.embeddings,
    completedAt: new Date().toISOString()
  };
}
