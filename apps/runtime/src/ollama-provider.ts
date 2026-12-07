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
  constructor(readonly code: "OLLAMA_UNAVAILABLE" | "OLLAMA_INVALID_RESPONSE" | "OLLAMA_REQUEST_FAILED", message: string) {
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
