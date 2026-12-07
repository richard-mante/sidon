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
      providerType: "openai",
      modelId: "openai/gpt-oss-20b",
      messages: [{ role: "user", content: "Hello" }]
    }, fetcher),
    (error: unknown) => error instanceof ModelGatewayError
      && error.code === "MODEL_PROVIDER_NOT_CONNECTED"
      && error.message.includes("No cloud fallback")
  );
  assert.equal(called, false);
});


test("model gateway routes NVIDIA inference only with a secure runtime credential", async () => {
  const fetcher: typeof fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body)) as { model: string };
    return mockResponse({ choices: [{ message: { role: "assistant", content: `NVIDIA model ${body.model} replied.` } }] });
  };
  const result = await generateModelResponse({
    providerType: "nvidia-nim",
    modelId: "nvidia/nemotron-3.5-bolt-e4b",
    apiKey: "nvapi-abcdefghijklmnopqrstuvwxyz0123456789",
    messages: [{ role: "user", content: "Hello" }]
  }, fetcher);
  assert.equal(result.providerType, "nvidia-nim");
  assert.equal(result.modelId, "nvidia/nemotron-3.5-bolt-e4b");
  assert.match(result.content, /NVIDIA model/);
});

test("model gateway rejects NVIDIA inference when the native host supplies no credential", async () => {
  let called = false;
  const fetcher: typeof fetch = async () => { called = true; return mockResponse({}); };
  await assert.rejects(
    () => generateModelResponse({
      providerType: "nvidia-nim",
      modelId: "nvidia/nemotron-3.5-bolt-e4b",
      messages: [{ role: "user", content: "Hello" }]
    }, fetcher),
    (error: unknown) => error instanceof ModelGatewayError && error.code === "MODEL_CREDENTIAL_MISSING"
  );
  assert.equal(called, false);
});
