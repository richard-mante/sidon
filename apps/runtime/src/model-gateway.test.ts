import assert from "node:assert/strict";
import test from "node:test";
import { generateModelResponse, ModelGatewayError } from "./model-gateway.js";

const mockResponse = (body: unknown) => new Response(JSON.stringify(body), {
  status: 200,
  headers: { "content-type": "application/json" }
});

test("model gateway routes an explicitly selected local Ollama model", async () => {
  const fetcher: typeof fetch = async input => String(input).endsWith("/api/tags")
    ? mockResponse({ models: [{ name: "qwen3:8b", model: "qwen3:8b" }] })
    : mockResponse({ message: { role: "assistant", content: "Local response." }, done: true });
  const result = await generateModelResponse({
    providerType: "ollama",
    modelId: "ollama/qwen3:8b",
    messages: [{ role: "user", content: "Hello" }]
  }, fetcher);
  assert.equal(result.providerType, "ollama");
  assert.equal(result.modelId, "qwen3:8b");
  assert.equal(result.content, "Local response.");
});

test("model gateway refuses an unimplemented cloud provider without fallback", async () => {
  let called = false;
  const fetcher: typeof fetch = async () => {
    called = true;
    return mockResponse({});
  };
  await assert.rejects(
    () => generateModelResponse({
      providerType: "nvidia-nim",
      modelId: "nvidia/nemotron-3.5-bolt-e4b",
      messages: [{ role: "user", content: "Hello" }]
    }, fetcher),
    (error: unknown) => error instanceof ModelGatewayError
      && error.code === "MODEL_PROVIDER_NOT_CONNECTED"
      && error.message.includes("No cloud fallback")
  );
  assert.equal(called, false);
});
