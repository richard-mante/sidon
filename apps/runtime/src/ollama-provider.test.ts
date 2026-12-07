import assert from "node:assert/strict";
import test from "node:test";
import { getOllamaStatus, listOllamaModels, OllamaProviderError } from "./ollama-provider.js";

const mockResponse = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json" }
});

test("Ollama status uses the local default endpoint and returns a version", async () => {
  let requestedUrl = "";
  const fetcher: typeof fetch = async (input) => {
    requestedUrl = String(input);
    return mockResponse({ version: "0.13.0" });
  };
  const result = await getOllamaStatus(fetcher);
  assert.equal(requestedUrl, "http://127.0.0.1:11434/api/version");
  assert.equal(result.connected, true);
  assert.equal(result.version, "0.13.0");
});

test("Ollama model discovery returns installed models without inventing capabilities", async () => {
  const fetcher: typeof fetch = async () => mockResponse({
    models: [{
      name: "qwen3:8b",
      model: "qwen3:8b",
      modified_at: "2026-12-06T10:00:00Z",
      size: 5000000000,
      digest: "abc123",
      details: { format: "gguf", family: "qwen3", families: ["qwen3"], parameter_size: "8.2B", quantization_level: "Q4_K_M" }
    }]
  });
  const result = await listOllamaModels(fetcher);
  assert.equal(result.models.length, 1);
  assert.equal(result.models[0]?.id, "ollama/qwen3:8b");
  assert.equal(result.models[0]?.parameterSize, "8.2B");
  assert.equal(result.models[0]?.capabilities, "not-probed");
});

test("Ollama discovery handles an unavailable daemon with a safe diagnostic", async () => {
  const fetcher: typeof fetch = async () => { throw new Error("connection refused"); };
  await assert.rejects(
    () => getOllamaStatus(fetcher),
    (error: unknown) => error instanceof OllamaProviderError
      && error.code === "OLLAMA_UNAVAILABLE"
      && !error.message.includes("connection refused")
  );
});

test("Ollama discovery rejects malformed model inventory", async () => {
  const fetcher: typeof fetch = async () => mockResponse({ models: [{ name: "" }] });
  await assert.rejects(
    () => listOllamaModels(fetcher),
    (error: unknown) => error instanceof OllamaProviderError && error.code === "OLLAMA_INVALID_RESPONSE"
  );
});

test("Ollama non-success HTTP responses do not expose provider response bodies", async () => {
  const fetcher: typeof fetch = async () => mockResponse({ error: "internal details" }, 500);
  await assert.rejects(
    () => getOllamaStatus(fetcher),
    (error: unknown) => error instanceof OllamaProviderError
      && error.code === "OLLAMA_REQUEST_FAILED"
      && !error.message.includes("internal details")
  );
});

test("Ollama discovery rejects oversized local responses", async () => {
  const fetcher: typeof fetch = async () => new Response(JSON.stringify({ models: [], extra: "x".repeat(2 * 1024 * 1024) }), {
    status: 200,
    headers: { "content-type": "application/json" }
  });
  await assert.rejects(
    () => listOllamaModels(fetcher),
    (error: unknown) => error instanceof OllamaProviderError && error.code === "OLLAMA_INVALID_RESPONSE"
  );
});

test("Ollama model discovery tolerates models with unknown family metadata", async () => {
  const fetcher: typeof fetch = async () => mockResponse({
    models: [{ name: "custom-model:latest", details: { family: "custom", families: null } }]
  });
  const result = await listOllamaModels(fetcher);
  assert.equal(result.models[0]?.name, "custom-model:latest");
  assert.equal(result.models[0]?.families, undefined);
});
