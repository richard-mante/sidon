import { z } from "zod";
import { nvidiaFreeEndpoints } from "@sidon/contracts";
import type { OllamaChatMessage } from "./ollama-provider.js";

const NVIDIA_CHAT_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const MAX_CONTEXT_CHARACTERS = 32_000;
const MAX_OUTPUT_TOKENS = 1024;

const responseSchema = z.object({
  choices: z.array(z.object({
    message: z.object({
      role: z.string().optional(),
      content: z.string().max(16000)
    }).passthrough()
  }).passthrough()).min(1)
}).passthrough();

export class NvidiaProviderError extends Error {
  constructor(
    readonly code: "NVIDIA_MODEL_NOT_SUPPORTED" | "NVIDIA_CREDENTIAL_INVALID" | "NVIDIA_AUTHENTICATION_FAILED" | "NVIDIA_QUOTA_OR_ACCESS" | "NVIDIA_RATE_LIMITED" | "NVIDIA_REQUEST_FAILED" | "NVIDIA_REQUEST_TIMEOUT" | "NVIDIA_INVALID_RESPONSE",
    message: string
  ) {
    super(message);
    this.name = "NvidiaProviderError";
  }
}

export async function generateNvidiaChat(
  modelId: string,
  messages: OllamaChatMessage[],
  apiKey: string,
  fetcher: typeof fetch = fetch
): Promise<{ provider: "nvidia-nim"; model: string; content: string; completedAt: string }> {
  const allowedModels = nvidiaFreeEndpoints
    .filter(model => model.integrationStatus === "chat_api_verified" && model.apiOperation === "chat_completions")
    .map(model => model.apiModelId)
    .filter((value): value is string => Boolean(value));
  if (!allowedModels.includes(modelId)) {
    throw new NvidiaProviderError("NVIDIA_MODEL_NOT_SUPPORTED", "This model does not have a verified NVIDIA chat-completions endpoint in SIDON's catalogue.");
  }
  if (
    apiKey.length < 24 ||
    apiKey.length > 512 ||
    !apiKey.startsWith("nvapi-") ||
    !/^[A-Za-z0-9_-]+$/.test(apiKey)
  ) {
    throw new NvidiaProviderError("NVIDIA_CREDENTIAL_INVALID", "SIDON could not validate the stored NVIDIA API credential.");
  }
  if (messages.length < 1 || messages.length > 50 || messages.some(message => !message.content.trim() || message.content.length > 16000)) {
    throw new NvidiaProviderError("NVIDIA_REQUEST_FAILED", "The conversation context is outside the supported size limits.");
  }

  const selectedContext: OllamaChatMessage[] = [];
  let contextCharacters = 0;
  for (const message of [...messages].reverse()) {
    if (contextCharacters + message.content.length > MAX_CONTEXT_CHARACTERS) break;
    selectedContext.unshift(message);
    contextCharacters += message.content.length;
  }

  let response: Response;
  try {
    response = await fetcher(NVIDIA_CHAT_URL, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: modelId,
        messages: [
          { role: "system", content: "You are SIDON, a private AI operating environment for a founder building and operating software ventures. Be clear, practical, thoughtful and honest. Ask concise clarifying questions when essential information is missing. You do not have tools, repository access, external browsing or execution capability in this conversation. Never claim that you changed files, ran commands, deployed software, contacted people or executed an operation. When a request requires an action, help the founder clarify the intended outcome and explain that execution must be performed by an explicitly connected and authorized SIDON capability. Respect privacy: do not ask the founder to disclose API keys, passwords or other secrets in chat." },
          ...selectedContext
        ],
        max_tokens: MAX_OUTPUT_TOKENS,
        temperature: 0.2,
        stream: false
      }),
      signal: AbortSignal.timeout(120_000),
      redirect: "error"
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new NvidiaProviderError("NVIDIA_REQUEST_TIMEOUT", "NVIDIA took too long to respond. Try again later or choose a local model.");
    }
    throw new NvidiaProviderError("NVIDIA_REQUEST_FAILED", "SIDON could not reach NVIDIA NIM. Check the internet connection and try again.");
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new NvidiaProviderError("NVIDIA_AUTHENTICATION_FAILED", "NVIDIA rejected the stored API key or this account does not have access to the selected model.");
    }
    if (response.status === 402) {
      throw new NvidiaProviderError("NVIDIA_QUOTA_OR_ACCESS", "NVIDIA requires additional access or credits for this model. Check the model's current access terms.");
    }
    if (response.status === 429) {
      throw new NvidiaProviderError("NVIDIA_RATE_LIMITED", "NVIDIA rate-limited this request. Wait before trying again.");
    }
    throw new NvidiaProviderError("NVIDIA_REQUEST_FAILED", `NVIDIA NIM could not complete the request (HTTP ${response.status}).`);
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new NvidiaProviderError("NVIDIA_INVALID_RESPONSE", "NVIDIA returned an unexpected response type.");
  }

  let body: unknown;
  try {
    const text = await response.text();
    if (Buffer.byteLength(text, "utf8") > MAX_RESPONSE_BYTES) {
      throw new NvidiaProviderError("NVIDIA_INVALID_RESPONSE", "NVIDIA's response exceeded the allowed size.");
    }
    body = JSON.parse(text) as unknown;
  } catch (error) {
    if (error instanceof NvidiaProviderError) throw error;
    throw new NvidiaProviderError("NVIDIA_INVALID_RESPONSE", "NVIDIA returned an invalid model response.");
  }

  const parsed = responseSchema.safeParse(body);
  const content = parsed.success ? parsed.data.choices[0]?.message.content.trim() : "";
  if (!content) {
    throw new NvidiaProviderError("NVIDIA_INVALID_RESPONSE", "NVIDIA returned an incomplete assistant response.");
  }
  return {
    provider: "nvidia-nim",
    model: modelId,
    content,
    completedAt: new Date().toISOString()
  };
}
