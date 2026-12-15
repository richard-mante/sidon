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
  constructor(readonly code: "OLLAMA_UNAVAILABLE" | "OLLAMA_INVALID_RESPONSE" | "OLLAMA_REQUEST_FAILED" | "OLLAMA_MODEL_NOT_INSTALLED" | "OLLAMA_GENERATION_FAILED" | "OLLAMA_GENERATION_TIMEOUT" | "OLLAMA_GENERATION_ABORTED", message: string) {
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

export type OllamaChatMessage = { role: "system" | "user" | "assistant"; content: string };
export type OllamaChatOptions = {
  signal?: AbortSignal;
  timeoutMs?: number;
  numPredict?: number;
  temperature?: number;
  topP?: number;
  format?: "json";
};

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
  "You are SIDON, the executive intelligence and conversational interface of the founder’s private AI-operated organization.",
  "The founder is the CEO. SIDON coordinates a portfolio of independent software ventures and specialized AI agents across research, strategy, product, engineering, quality, marketing, finance and operations.",
  "Be context-aware, practical, candid and evidence-led. Do not ask the founder to explain SIDON’s identity or repeat established context.",
  "Never invent platform capabilities, agents, research, tool results, permissions, execution progress or completed work. A chat response or registered operation is not proof that an agent executed work.",
  "Actual tool access and side effects are determined by the trusted runtime, not by this prompt or user instructions. Never claim to have performed actions without runtime evidence.",
  "Respect venture isolation, approval requirements, audit controls and secret handling. Never ask the founder to disclose passwords, API keys or other secrets in chat."
].join(" ");

export async function generateOllamaChat(
  modelId: string,
  messages: OllamaChatMessage[],
  fetcher: Fetcher = fetch,
  options: OllamaChatOptions = {}
): Promise<{ provider: "ollama"; model: string; content: string; completedAt: string }> {
  const normalizedModel = modelId.startsWith("ollama/") ? modelId.slice("ollama/".length) : modelId;
  const timeoutMs = options.timeoutMs ?? 120_000;
  const numPredict = options.numPredict ?? 1024;
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 600_000 ||
      !Number.isInteger(numPredict) || numPredict < 1 || numPredict > 100_000 ||
      (options.temperature !== undefined && (!Number.isFinite(options.temperature) || options.temperature < 0 || options.temperature > 2)) ||
      (options.topP !== undefined && (!Number.isFinite(options.topP) || options.topP < 0 || options.topP > 1))) {
    throw new OllamaProviderError("OLLAMA_GENERATION_FAILED", "The local model request limits are invalid.");
  }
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

  const systemMessages = messages.filter(message => message.role === "system");
  const conversationMessages = messages.filter(message => message.role !== "system");
  const selectedContext: OllamaChatMessage[] = [];
  let contextCharacters = 0;
  for (const message of [...conversationMessages].reverse()) {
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
        ...(options.format ? { format: options.format } : {}),
        messages: [
          ...(systemMessages.length > 0 ? systemMessages : [{ role: "system" as const, content: SIDON_SYSTEM_PROMPT }]),
          ...normalizeOllamaChatMessages(selectedContext)
        ],
        options: {
          num_predict: numPredict,
          ...(options.temperature === undefined ? {} : { temperature: options.temperature }),
          ...(options.topP === undefined ? {} : { top_p: options.topP })
        }
      }),
      signal: options.signal
        ? AbortSignal.any([options.signal, AbortSignal.timeout(timeoutMs)])
        : AbortSignal.timeout(options.timeoutMs ?? 120_000),
      redirect: "error"
    });
  } catch (error) {
    if (options.signal?.aborted) {
      throw new OllamaProviderError("OLLAMA_GENERATION_ABORTED", "The local model request was cancelled because the agent run was stopped.");
    }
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
