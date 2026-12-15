import assert from "node:assert/strict";
import test from "node:test";
import { generateOllamaChat, getOllamaStatus, listOllamaModels, normalizeOllamaChatMessages, OllamaProviderError } from "./ollama-provider.js";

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


test("Ollama chat generates a bounded local reply using only an installed model", async () => {
  const calls: Array<{ url: string; body?: Record<string, unknown> }> = [];
  const fetcher: typeof fetch = async (input, init) => {
    const url = String(input);
    if (url.endsWith("/api/tags")) {
      calls.push({ url });
      return mockResponse({ models: [{ name: "qwen3:8b", model: "qwen3:8b" }] });
    }
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    calls.push({ url, body });
    return mockResponse({ model: "qwen3:8b", message: { role: "assistant", content: "Let's break the work into milestones." }, done: true });
  };
  const result = await generateOllamaChat("ollama/qwen3:8b", [
    { role: "user", content: "Help me plan SIDON." }
  ], fetcher);
  assert.equal(result.provider, "ollama");
  assert.equal(result.model, "qwen3:8b");
  assert.match(result.content, /milestones/);
  assert.equal(calls.length, 2);
  assert.equal(calls[0]?.url, "http://127.0.0.1:11434/api/tags");
  assert.equal(calls[1]?.url, "http://127.0.0.1:11434/api/chat");
  assert.equal(calls[1]?.body?.model, "qwen3:8b");
  assert.equal(calls[1]?.body?.stream, false);
  const messages = calls[1]?.body?.messages as Array<{ role: string; content: string }>;
  assert.equal(messages[0]?.role, "system");
  assert.equal(messages[1]?.content, "Help me plan SIDON.");
});

test("Ollama chat refuses to generate with a model that is not installed", async () => {
  let generationRequested = false;
  const fetcher: typeof fetch = async (input) => {
    if (String(input).endsWith("/api/tags")) return mockResponse({ models: [] });
    generationRequested = true;
    return mockResponse({});
  };
  await assert.rejects(
    () => generateOllamaChat("qwen3:8b", [{ role: "user", content: "Hello" }], fetcher),
    (error: unknown) => error instanceof OllamaProviderError && error.code === "OLLAMA_MODEL_NOT_INSTALLED"
  );
  assert.equal(generationRequested, false);
});

test("Ollama chat rejects empty context and incomplete model responses", async () => {
  const emptyInventory: typeof fetch = async () => mockResponse({ models: [{ name: "qwen3:8b" }] });
  await assert.rejects(
    () => generateOllamaChat("qwen3:8b", [], emptyInventory),
    (error: unknown) => error instanceof OllamaProviderError && error.code === "OLLAMA_GENERATION_FAILED"
  );
  const incomplete: typeof fetch = async (input) => String(input).endsWith("/api/tags")
    ? mockResponse({ models: [{ name: "qwen3:8b" }] })
    : mockResponse({ model: "qwen3:8b", message: { role: "assistant", content: "" }, done: true });
  await assert.rejects(
    () => generateOllamaChat("qwen3:8b", [{ role: "user", content: "Hello" }], incomplete),
    (error: unknown) => error instanceof OllamaProviderError && error.code === "OLLAMA_INVALID_RESPONSE"
  );
});

test("Ollama chat maps local model timeouts to a safe diagnostic", async () => {
  const timeout: typeof fetch = async (input) => {
    if (String(input).endsWith("/api/tags")) return mockResponse({ models: [{ name: "qwen3:8b" }] });
    throw new DOMException("internal timeout detail", "TimeoutError");
  };
  await assert.rejects(
    () => generateOllamaChat("qwen3:8b", [{ role: "user", content: "Hello" }], timeout),
    (error: unknown) => error instanceof OllamaProviderError
      && error.code === "OLLAMA_GENERATION_TIMEOUT"
      && !error.message.includes("internal timeout detail")
  );
});

test("chat context merges consecutive messages into valid alternating turns", () => {
  const normalized = normalizeOllamaChatMessages([
    { role: "user", content: "First thought" },
    { role: "user", content: "Second thought" },
    { role: "assistant", content: "Response" },
    { role: "user", content: "Follow-up" }
  ]);
  assert.deepEqual(normalized, [
    { role: "user", content: "First thought\n\nSecond thought" },
    { role: "assistant", content: "Response" },
    { role: "user", content: "Follow-up" }
  ]);
});


test("Ollama chat supports bounded JSON output and caller cancellation", async () => {
  const controller = new AbortController();
  let chatBody: Record<string, unknown> | undefined;
  const fetcher: typeof fetch = async (input, init) => {
    if (String(input).endsWith("/api/tags")) {
      return mockResponse({ models: [{ name: "qwen3:8b", model: "qwen3:8b" }] });
    }
    chatBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return mockResponse({
      message: { role: "assistant", content: JSON.stringify({ summary: "Plan", evidenceRefs: [] }) },
      done: true
    });
  };
  const result = await generateOllamaChat(
    "ollama/qwen3:8b",
    [{ role: "user", content: "Return JSON." }],
    fetcher,
    { signal: controller.signal, timeoutMs: 30_000, numPredict: 500, format: "json" }
  );
  assert.match(result.content, /evidenceRefs/);
  assert.equal(chatBody?.format, "json");
  assert.deepEqual(chatBody?.options, { num_predict: 500 });

  const aborted = new AbortController();
  let abortFetches = 0;
  const abortingFetcher: typeof fetch = async (input) => {
    abortFetches += 1;
    if (String(input).endsWith("/api/tags")) {
      return mockResponse({ models: [{ name: "qwen3:8b", model: "qwen3:8b" }] });
    }
    aborted.abort();
    throw new Error("request aborted");
  };
  await assert.rejects(
    () => generateOllamaChat(
      "ollama/qwen3:8b",
      [{ role: "user", content: "Return JSON." }],
      abortingFetcher,
      { signal: aborted.signal }
    ),
    (error: unknown) => error instanceof OllamaProviderError &&
      error.code === "OLLAMA_GENERATION_ABORTED"
  );
  assert.equal(abortFetches, 2);
});
