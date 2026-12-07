import assert from "node:assert/strict";
import test from "node:test";
import { nvidiaFreeEndpoints } from "@sidon/contracts";
import { generateNvidiaChat, NvidiaProviderError } from "./nvidia-provider.js";

const apiKey = "nvapi-abcdefghijklmnopqrstuvwxyz0123456789";
const mockResponse = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json" }
});

const defaultModel = nvidiaFreeEndpoints.find(model => model.integrationStatus === "chat_api_verified" && model.apiOperation === "chat_completions")!;

test("NVIDIA adapter calls the official chat-completions endpoint with an allowlisted model", async () => {
  let requestedUrl = "";
  let requestHeaders: Headers | undefined;
  let requestBody: Record<string, unknown> | undefined;
  const fetcher: typeof fetch = async (input, init) => {
    requestedUrl = String(input);
    requestHeaders = new Headers(init?.headers);
    requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return mockResponse({ choices: [{ message: { role: "assistant", content: "A grounded NVIDIA response." } }] });
  };
  const result = await generateNvidiaChat(defaultModel.apiModelId!, [
    { role: "user", content: "First part." },
    { role: "user", content: "Help me plan the next step." }
  ], apiKey, fetcher);
  assert.equal(requestedUrl, "https://integrate.api.nvidia.com/v1/chat/completions");
  assert.equal(requestHeaders?.get("authorization"), `Bearer ${apiKey}`);
  assert.equal(requestBody?.model, defaultModel.apiModelId);
  assert.equal(requestBody?.stream, false);
  assert.equal(requestBody?.max_tokens, 1024);
  assert.equal(JSON.stringify(requestBody).includes(apiKey), false);
  const messages = requestBody?.messages as Array<{ role: string; content: string }>;
  assert.equal(messages[0]?.role, "system");
  assert.equal(messages[1]?.content, "First part.\n\nHelp me plan the next step.");
  assert.equal(result.provider, "nvidia-nim");
  assert.equal(result.model, defaultModel.apiModelId);
  assert.equal(result.content, "A grounded NVIDIA response.");
});

test("NVIDIA adapter rejects models without a verified chat-completions ID", async () => {
  let called = false;
  const fetcher: typeof fetch = async () => { called = true; return mockResponse({}); };
  await assert.rejects(
    () => generateNvidiaChat("nvidia/unverified-model", [{ role: "user", content: "Hello" }], apiKey, fetcher),
    (error: unknown) => error instanceof NvidiaProviderError && error.code === "NVIDIA_MODEL_NOT_SUPPORTED"
  );
  assert.equal(called, false);
});

test("NVIDIA adapter rejects malformed API keys before making a request", async () => {
  let called = false;
  const fetcher: typeof fetch = async () => { called = true; return mockResponse({}); };
  await assert.rejects(
    () => generateNvidiaChat(defaultModel.apiModelId!, [{ role: "user", content: "Hello" }], "not-a-key", fetcher),
    (error: unknown) => error instanceof NvidiaProviderError && error.code === "NVIDIA_CREDENTIAL_INVALID"
  );
  assert.equal(called, false);
});

test("NVIDIA adapter maps authentication, quota and rate-limit responses safely", async () => {
  for (const [status, code] of [
    [401, "NVIDIA_AUTHENTICATION_FAILED"],
    [402, "NVIDIA_QUOTA_OR_ACCESS"],
    [429, "NVIDIA_RATE_LIMITED"]
  ] as const) {
    const fetcher: typeof fetch = async () => mockResponse({ detail: "private provider diagnostics" }, status);
    await assert.rejects(
      () => generateNvidiaChat(defaultModel.apiModelId!, [{ role: "user", content: "Hello" }], apiKey, fetcher),
      (error: unknown) => error instanceof NvidiaProviderError
        && error.code === code
        && !error.message.includes("private provider diagnostics")
    );
  }
});

test("NVIDIA adapter rejects incomplete or non-JSON responses", async () => {
  const incomplete: typeof fetch = async () => mockResponse({ choices: [] });
  await assert.rejects(
    () => generateNvidiaChat(defaultModel.apiModelId!, [{ role: "user", content: "Hello" }], apiKey, incomplete),
    (error: unknown) => error instanceof NvidiaProviderError && error.code === "NVIDIA_INVALID_RESPONSE"
  );
  const nonJson: typeof fetch = async () => new Response("not json", { status: 200, headers: { "content-type": "text/plain" } });
  await assert.rejects(
    () => generateNvidiaChat(defaultModel.apiModelId!, [{ role: "user", content: "Hello" }], apiKey, nonJson),
    (error: unknown) => error instanceof NvidiaProviderError && error.code === "NVIDIA_INVALID_RESPONSE"
  );
});


test("NVIDIA chat adapter accepts the three verified multimodal chat models for text requests", async () => {
  const modelIds = [
    "moonshotai/kimi-k3.1-pro",
    "mistralai/mistral-large-4-1t-a52b",
    "minimaxai/minimax-m3.1-flash"
  ];
  for (const modelId of modelIds) {
    const fetcher: typeof fetch = async (_input, init) => {
      const body = JSON.parse(String(init?.body)) as { model: string };
      assert.equal(body.model, modelId);
      return mockResponse({ choices: [{ message: { role: "assistant", content: "Text chat is available." } }] });
    };
    const result = await generateNvidiaChat(modelId, [{ role: "user", content: "Summarize this plan." }], apiKey, fetcher);
    assert.equal(result.model, modelId);
    assert.equal(result.content, "Text chat is available.");
  }
});
