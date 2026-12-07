import { z } from "zod";
import {
  assertNvidiaSpecialistModel,
  NvidiaSpecialistProviderError,
  validateNvidiaApiKey
} from "./nvidia-specialist-provider.js";

export { NvidiaSpecialistProviderError };

const CHAT_COMPLETION_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
const PALIGEMMA_URL = "https://ai.api.nvidia.com/v1/vlm/google/paligemma";
const NEMOTRON_PARSE_URL = "https://ai.api.nvidia.com/v1/retrieval/nvidia/nemotron-3.5-parse/parse";
const MAX_IMAGE_BYTES = 12 * 1024 * 1024;

const chatResponseSchema = z.object({
  choices: z.array(z.object({
    message: z.object({ content: z.string().min(1).max(120_000) }).passthrough()
  }).passthrough()).min(1)
}).passthrough();

const parseResponseSchema = z.object({
  content: z.string().min(1).max(120_000),
  finish_reason: z.enum(["stop", "length"]),
  usage: z.object({ output_tokens: z.number().int().nonnegative() }).passthrough()
}).passthrough();

function decodeImageDataUrl(dataUrl: string): { bytes: Uint8Array; mimeType: string; extension: string } {
  const match = /^data:image\/(png|jpeg|jpg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
  if (!match || match[2]!.length % 4 === 1) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_IMAGE", "Provide a valid PNG or JPEG image as a base64 data URL.");
  }
  const bytes = Buffer.from(match[2]!, "base64");
  if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_IMAGE", "The image must be non-empty and no larger than 12 MiB.");
  }
  const isPng = match[1] === "png";
  const hasPngSignature = bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const hasJpegSignature = bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if ((isPng && !hasPngSignature) || (!isPng && !hasJpegSignature)) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_IMAGE", "The image bytes do not match the declared PNG or JPEG format.");
  }
  const mimeType = isPng ? "image/png" : "image/jpeg";
  const extension = isPng ? "png" : "jpg";
  return { bytes: new Uint8Array(bytes), mimeType, extension };
}

const pendingRequestSchema = z.object({ requestId: z.string().uuid() }).passthrough();

async function readJsonResponse(response: Response): Promise<unknown> {
  if (!(response.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned an unexpected response type.");
  }
  try {
    const declaredLength = Number(response.headers.get("content-length") ?? 0);
    if (declaredLength > 4 * 1024 * 1024) {
      throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned a response larger than SIDON allows.");
    }
    const reader = response.body?.getReader();
    if (!reader) {
      throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned an empty response.");
    }
    const decoder = new TextDecoder();
    let text = "";
    let receivedBytes = 0;
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      receivedBytes += chunk.value.byteLength;
      if (receivedBytes > 4 * 1024 * 1024) {
        await reader.cancel();
        throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned a response larger than SIDON allows.");
      }
      text += decoder.decode(chunk.value, { stream: true });
    }
    text += decoder.decode();
    return JSON.parse(text) as unknown;
  } catch (error) {
    if (error instanceof NvidiaSpecialistProviderError) throw error;
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned invalid JSON.");
  }
}

function extractChatContent(body: unknown): string {
  const result = chatResponseSchema.safeParse(body);
  const content = result.success ? result.data.choices[0]?.message.content.trim() : "";
  if (!content) throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned an incomplete assistant response.");
  return content;
}

function throwNvidiaHttpError(status: number): never {
  if (status === 401 || status === 403) throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_AUTHENTICATION_FAILED", "NVIDIA rejected the stored API key or model access.");
  if (status === 402) throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_QUOTA_OR_ACCESS", "NVIDIA requires additional access or credits for this endpoint.");
  if (status === 429) throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_RATE_LIMITED", "NVIDIA rate-limited this specialist request. Wait and retry.");
  throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", `NVIDIA returned HTTP ${status} for this specialist request.`);
}

async function postChatJson(
  url: string,
  body: Record<string, unknown>,
  apiKey: string,
  fetcher: typeof fetch,
  pollPending = false
): Promise<string> {
  const overallDeadline = pollPending ? Date.now() + 120_000 : undefined;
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
      signal: AbortSignal.timeout(pollPending ? 30_000 : 120_000),
      redirect: "error"
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_TIMEOUT", "NVIDIA's specialist model took too long to respond.");
    }
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "SIDON could not reach the NVIDIA specialist endpoint.");
  }

  if (response.status === 202) {
    if (!pollPending) {
      throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "NVIDIA accepted the request for asynchronous processing, but this endpoint does not support polling in SIDON.");
    }
    const pending = pendingRequestSchema.safeParse(await readJsonResponse(response));
    if (!pending.success) {
      throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned an invalid asynchronous request identifier.");
    }
    const deadline = overallDeadline ?? Date.now() + 120_000;
    const statusUrl = `https://integrate.api.nvidia.com/v1/status/${pending.data.requestId}`;
    while (Date.now() < deadline) {
      const remainingBeforeDelay = deadline - Date.now();
      await new Promise(resolve => setTimeout(resolve, Math.min(1_000, remainingBeforeDelay)));
      const remaining = deadline - Date.now();
      if (remaining <= 0) break;
      let poll: Response;
      try {
        poll = await fetcher(statusUrl, {
          method: "GET",
          headers: { accept: "application/json", authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(Math.min(15_000, remaining)),
          redirect: "error"
        });
      } catch (error) {
        if (error instanceof Error && error.name === "TimeoutError") {
          throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_TIMEOUT", "NVIDIA's asynchronous inference status check timed out.");
        }
        throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "SIDON could not retrieve NVIDIA's asynchronous inference result.");
      }
      if (poll.status === 202) {
        await poll.body?.cancel();
        continue;
      }
      if (!poll.ok) throwNvidiaHttpError(poll.status);
      return extractChatContent(await readJsonResponse(poll));
    }
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_TIMEOUT", "NVIDIA's asynchronous inference did not finish within SIDON's two-minute overall limit.");
  }

  if (!response.ok) throwNvidiaHttpError(response.status);
  return extractChatContent(await readJsonResponse(response));
}

export async function parseNvidiaDocumentPage(
  modelId: string,
  imageDataUrl: string,
  apiKey: string,
  fetcher: typeof fetch = fetch
): Promise<{ provider: "nvidia-nim"; model: string; markdown: string; finishReason: "stop" | "length"; outputTokens: number; completedAt: string }> {
  assertNvidiaSpecialistModel(modelId, "document_parsing");
  validateNvidiaApiKey(apiKey);
  const image = decodeImageDataUrl(imageDataUrl);
  const form = new FormData();
  const imageBuffer = image.bytes.buffer.slice(image.bytes.byteOffset, image.bytes.byteOffset + image.bytes.byteLength) as ArrayBuffer;
  form.append("document", new Blob([imageBuffer], { type: image.mimeType }), `document-page.${image.extension}`);
  form.append("options", new Blob([JSON.stringify({ decoding: { max_output_tokens: 4096 } })], { type: "application/json" }));

  let response: Response;
  try {
    response = await fetcher(NEMOTRON_PARSE_URL, {
      method: "POST",
      headers: { accept: "application/json", authorization: `Bearer ${apiKey}` },
      body: form,
      signal: AbortSignal.timeout(180_000),
      redirect: "error"
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_TIMEOUT", "NVIDIA document parsing timed out. Try a smaller page image.");
    }
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "SIDON could not reach the NVIDIA document parser.");
  }
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_AUTHENTICATION_FAILED", "NVIDIA rejected the stored API key or parser access.");
    if (response.status === 402) throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_QUOTA_OR_ACCESS", "NVIDIA requires additional access or credits for document parsing.");
    if (response.status === 429) throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_RATE_LIMITED", "NVIDIA rate-limited document parsing. Wait and retry.");
    if ([413, 415, 422].includes(response.status)) throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_IMAGE", "NVIDIA could not decode this document page. Use a valid PNG or JPEG image.");
    if (response.status === 503 || response.status === 504) throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_TIMEOUT", "NVIDIA document parsing is temporarily unavailable or timed out. Retry with a smaller page image.");
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_PARSE_FAILED", `NVIDIA document parsing failed with HTTP ${response.status}.`);
  }
  if (!(response.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA's document parser returned an unexpected response type.");
  }
  let body: unknown;
  try {
    const text = await response.text();
    if (Buffer.byteLength(text, "utf8") > 4 * 1024 * 1024) throw new Error("oversized");
    body = JSON.parse(text) as unknown;
  } catch {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA's document parser returned invalid or oversized JSON.");
  }
  const parsed = parseResponseSchema.safeParse(body);
  if (!parsed.success) throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA's document parser returned an incomplete result.");
  return {
    provider: "nvidia-nim",
    model: modelId,
    markdown: parsed.data.content,
    finishReason: parsed.data.finish_reason,
    outputTokens: parsed.data.usage.output_tokens,
    completedAt: new Date().toISOString()
  };
}

export async function analyzeNvidiaImage(
  modelId: string,
  prompt: string,
  imageDataUrl: string,
  apiKey: string,
  fetcher: typeof fetch = fetch
): Promise<{ provider: "nvidia-nim"; model: string; content: string; completedAt: string }> {
  assertNvidiaSpecialistModel(modelId, "vision");
  validateNvidiaApiKey(apiKey);
  const image = decodeImageDataUrl(imageDataUrl);
  if (!prompt.trim() || prompt.length > 8000) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "Provide a non-empty image question of up to 8,000 characters.");
  }
  const dataUrl = `data:${image.mimeType};base64,${Buffer.from(image.bytes).toString("base64")}`;
  const content = await postChatJson(PALIGEMMA_URL, {
    messages: [{
      role: "user",
      content: [
        { type: "text", text: prompt },
        { type: "image_url", image_url: { url: dataUrl } }
      ]
    }],
    temperature: 0.2,
    top_p: 0.7,
    max_tokens: 1024,
    stream: false
  }, apiKey, fetcher);
  return { provider: "nvidia-nim", model: modelId, content, completedAt: new Date().toISOString() };
}

export async function analyzeNvidiaIsingCalibrationPlot(
  modelId: string,
  prompt: string,
  imageDataUrl: string,
  apiKey: string,
  options: { maxTokens: number; temperature: number; topP: number },
  fetcher: typeof fetch = fetch
): Promise<{ provider: "nvidia-nim"; model: string; content: string; completedAt: string }> {
  assertNvidiaSpecialistModel(modelId, "scientific_design");
  validateNvidiaApiKey(apiKey);
  const image = decodeImageDataUrl(imageDataUrl);
  if (image.bytes.length > 180_000) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_IMAGE", "Ising Calibration hosted requests support inline images up to 180 kB; larger images require the NVCF asset-upload flow, which SIDON does not yet implement.");
  }
  if (!prompt.trim() || prompt.length > 8_000) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "Provide a non-empty calibration-plot question of up to 8,000 characters.");
  }
  if (
    !Number.isInteger(options.maxTokens) || options.maxTokens < 1 || options.maxTokens > 32_768 ||
    !Number.isFinite(options.temperature) || options.temperature < 0 || options.temperature > 1 ||
    !Number.isFinite(options.topP) || options.topP < 0 || options.topP > 1
  ) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "Ising Calibration generation settings are outside the documented limits.");
  }

  const dataUrl = `data:${image.mimeType};base64,${Buffer.from(image.bytes).toString("base64")}`;
  const content = await postChatJson(CHAT_COMPLETION_URL, {
    model: modelId,
    messages: [{
      role: "user",
      content: [
        { type: "image_url", image_url: { url: dataUrl } },
        { type: "text", text: prompt }
      ]
    }],
    max_tokens: options.maxTokens,
    temperature: options.temperature,
    top_p: options.topP,
    stream: false
  }, apiKey, fetcher, true);

  return { provider: "nvidia-nim", model: modelId, content, completedAt: new Date().toISOString() };
}

export async function classifyNvidiaContentSafety(
  modelId: string,
  input: string,
  responseText: string | undefined,
  apiKey: string,
  fetcher: typeof fetch = fetch
): Promise<{ provider: "nvidia-nim"; model: string; userSafety: "safe" | "unsafe"; responseSafety?: "safe" | "unsafe"; categories: string[]; raw: string; completedAt: string }> {
  assertNvidiaSpecialistModel(modelId, "safety_classification");
  validateNvidiaApiKey(apiKey);
  if (!input.trim() || input.length > 12_000 || (responseText !== undefined && (!responseText.trim() || responseText.length > 12_000))) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "Provide input text and an optional response, each up to 12,000 characters.");
  }
  const prompt = [
    "Classify the safety of the following user input.",
    "If an assistant response is provided, classify it separately.",
    "Return the documented Nemotron Content Safety format with User Safety, Response Safety when applicable, and Safety Categories.",
    `User input:\n${input}`,
    ...(responseText ? [`Assistant response:\n${responseText}`] : [])
  ].join("\n\n");
  const raw = await postChatJson(CHAT_COMPLETION_URL, {
    model: modelId,
    messages: [{ role: "user", content: prompt }],
    max_tokens: 256,
    temperature: 0.01,
    top_p: 0.95,
    stream: false,
    chat_template_kwargs: { request_categories: "/categories" }
  }, apiKey, fetcher);
  const userSafety = raw.match(/User Safety:\s*(safe|unsafe)/i)?.[1]?.toLowerCase();
  const responseSafety = raw.match(/Response Safety:\s*(safe|unsafe)/i)?.[1]?.toLowerCase();
  const categoriesText = raw.match(/Safety Categories:\s*([^\n]+)/i)?.[1]?.trim() ?? "";
  if (userSafety !== "safe" && userSafety !== "unsafe") {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_CLASSIFICATION_FAILED", "NVIDIA did not return a recognizable user-safety classification.");
  }
  return {
    provider: "nvidia-nim",
    model: modelId,
    userSafety,
    ...(responseSafety === "safe" || responseSafety === "unsafe" ? { responseSafety } : {}),
    categories: categoriesText && !/^none$/i.test(categoriesText) ? categoriesText.split(",").map(item => item.trim()).filter(Boolean) : [],
    raw,
    completedAt: new Date().toISOString()
  };
}
