import assert from "node:assert/strict";
import test from "node:test";
import {
  detectNvidiaPii,
  generateNvidiaEmbeddings,
  NvidiaSpecialistProviderError,
  rerankNvidiaPassages
} from "./nvidia-specialist-provider.js";

const apiKey = `nvapi-${"a".repeat(48)}`;
const mockResponse = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json" }
});

test("NVIDIA embeddings use the verified hosted endpoint and preserve query/passage mode", async () => {
  let url = "";
  let headers: Headers | undefined;
  let body: Record<string, unknown> | undefined;
  const fetcher: typeof fetch = async (input, init) => {
    url = String(input);
    headers = new Headers(init?.headers);
    body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return mockResponse({
      data: [
        { index: 1, embedding: [0.4, 0.5, 0.6] },
        { index: 0, embedding: [0.1, 0.2, 0.3] }
      ]
    });
  };
  const result = await generateNvidiaEmbeddings(
    "nvidia/nemotron-3.5-embed-1b",
    ["First source passage", "Second source passage"],
    "passage",
    apiKey,
    fetcher
  );
  assert.equal(url, "https://integrate.api.nvidia.com/v1/embeddings");
  assert.equal(headers?.get("authorization"), `Bearer ${apiKey}`);
  assert.equal(body?.model, "nvidia/nemotron-3.5-embed-1b");
  assert.equal(body?.input_type, "passage");
  assert.equal(body?.encoding_format, "float");
  assert.equal(body?.embedding_type, "float");
  assert.equal(body?.truncate, "END");
  assert.equal(result.dimensions, 3);
  assert.deepEqual(result.embeddings, [[0.1, 0.2, 0.3], [0.4, 0.5, 0.6]]);
});

test("NVIDIA embeddings support the verified 8B model and query mode", async () => {
  const fetcher: typeof fetch = async (_input, init) => {
    const request = JSON.parse(String(init?.body)) as Record<string, unknown>;
    assert.equal(request.model, "nvidia/nemotron-3.5-embed-8b");
    assert.equal(request.input_type, "query");
    return mockResponse({ data: [{ index: 0, embedding: [1, 0] }] });
  };
  const result = await generateNvidiaEmbeddings(
    "nvidia/nemotron-3.5-embed-8b",
    ["How does SIDON retrieve knowledge?"],
    "query",
    apiKey,
    fetcher
  );
  assert.equal(result.inputType, "query");
  assert.deepEqual(result.embeddings, [[1, 0]]);
});

test("NVIDIA reranking sends passages to the documented retrieval endpoint and sorts by relevance", async () => {
  let url = "";
  let body: Record<string, unknown> | undefined;
  const fetcher: typeof fetch = async (input, init) => {
    url = String(input);
    body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return mockResponse({
      rankings: [
        { index: 1, logit: -0.2 },
        { index: 0, logit: -2.4 }
      ]
    });
  };
  const result = await rerankNvidiaPassages(
    "nvidia/nemotron-3.5-rerank-8b",
    "What is the SIDON Knowledge Universe?",
    ["A local settings panel.", "A provenance-backed knowledge graph and retrieval system."],
    apiKey,
    fetcher
  );
  assert.equal(url, "https://ai.api.nvidia.com/v1/retrieval/nvidia/nemotron-3.5-rerank-8b/reranking");
  assert.equal(body?.model, "nvidia/nemotron-3.5-rerank-8b");
  assert.deepEqual(body?.query, { text: "What is the SIDON Knowledge Universe?" });
  assert.deepEqual(body?.passages, [
    { text: "A local settings panel." },
    { text: "A provenance-backed knowledge graph and retrieval system." }
  ]);
  assert.equal(body?.truncate, "END");
  assert.deepEqual(result.rankings, [{ index: 1, logit: -0.2 }, { index: 0, logit: -2.4 }]);
});

test("NVIDIA specialist adapters reject unverified models and invalid credentials before network access", async () => {
  let called = false;
  const fetcher: typeof fetch = async () => { called = true; return mockResponse({}); };
  await assert.rejects(
    () => generateNvidiaEmbeddings("nvidia/unknown-embed", ["Hello"], "query", apiKey, fetcher),
    (error: unknown) => error instanceof NvidiaSpecialistProviderError && error.code === "NVIDIA_SPECIALIST_MODEL_NOT_SUPPORTED"
  );
  await assert.rejects(
    () => rerankNvidiaPassages("nvidia/nemotron-3.5-rerank-8b", "query", ["passage"], "invalid", fetcher),
    (error: unknown) => error instanceof NvidiaSpecialistProviderError && error.code === "NVIDIA_SPECIALIST_CREDENTIAL_INVALID"
  );
  assert.equal(called, false);
});

test("NVIDIA specialist adapters reject malformed and oversized batches", async () => {
  const fetcher: typeof fetch = async () => mockResponse({});
  await assert.rejects(
    () => generateNvidiaEmbeddings("nvidia/nemotron-3.5-embed-1b", [], "query", apiKey, fetcher),
    (error: unknown) => error instanceof NvidiaSpecialistProviderError && error.code === "NVIDIA_SPECIALIST_REQUEST_FAILED"
  );
  await assert.rejects(
    () => rerankNvidiaPassages("nvidia/nemotron-3.5-rerank-8b", "query", [], apiKey, fetcher),
    (error: unknown) => error instanceof NvidiaSpecialistProviderError && error.code === "NVIDIA_SPECIALIST_REQUEST_FAILED"
  );
  const invalidResponse: typeof fetch = async () => mockResponse({
    data: [{ index: 0, embedding: [1, 2] }, { index: 1, embedding: [1] }]
  });
  await assert.rejects(
    () => generateNvidiaEmbeddings("nvidia/nemotron-3.5-embed-1b", ["a", "b"], "passage", apiKey, invalidResponse),
    (error: unknown) => error instanceof NvidiaSpecialistProviderError && error.code === "NVIDIA_SPECIALIST_INVALID_RESPONSE"
  );
});

test("NVIDIA specialist adapters sanitize quota and rate-limit failures", async () => {
  for (const [status, code] of [
    [402, "NVIDIA_SPECIALIST_QUOTA_OR_ACCESS"],
    [429, "NVIDIA_SPECIALIST_RATE_LIMITED"]
  ] as const) {
    const fetcher: typeof fetch = async () => mockResponse({ detail: "private diagnostics" }, status);
    await assert.rejects(
      () => rerankNvidiaPassages("nvidia/nemotron-3.5-rerank-8b", "query", ["passage"], apiKey, fetcher),
      (error: unknown) => error instanceof NvidiaSpecialistProviderError
        && error.code === code
        && !error.message.includes("private diagnostics")
    );
  }
});


test("Nemotron 3.5 Rerank 1B uses its own verified hosted retrieval endpoint", async () => {
  let url = "";
  let body: Record<string, unknown> | undefined;
  const fetcher: typeof fetch = async (input, init) => {
    url = String(input);
    body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return mockResponse({ rankings: [{ index: 0, logit: 1.25 }, { index: 1, logit: -0.2 }] });
  };
  const result = await rerankNvidiaPassages(
    "nvidia/nemotron-3.5-rerank-1b",
    "Which passage explains the product?",
    ["General background.", "SIDON is a founder-first AI operating environment."],
    apiKey,
    fetcher
  );
  assert.equal(url, "https://ai.api.nvidia.com/v1/retrieval/nvidia/nemotron-3.5-rerank-1b/reranking");
  assert.equal(body?.model, "nvidia/nemotron-3.5-rerank-1b");
  assert.deepEqual(result.rankings.map(item => item.index), [0, 1]);
  assert.equal(result.model, "nvidia/nemotron-3.5-rerank-1b");
});


test("GLiNER2 PII extracts verified spans and builds a local redacted preview", async () => {
  let url = "";
  let headers: Headers | undefined;
  let body: Record<string, unknown> | undefined;
  const text = "Contact 👋 Jane Doe at jane.doe@example.test.";
  const personStart = Array.from(text.slice(0, text.indexOf("Jane Doe"))).length;
  const emailStart = Array.from(text.slice(0, text.indexOf("jane.doe@example.test"))).length;
  const fetcher: typeof fetch = async (input, init) => {
    url = String(input);
    headers = new Headers(init?.headers);
    body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return mockResponse({
      choices: [{
        message: {
          role: "assistant",
          content: JSON.stringify({
            entities: {
              person: [{ text: "Jane Doe", start: personStart, end: personStart + 8, confidence: 0.96 }],
              email: [{ text: "jane.doe@example.test", start: emailStart, end: emailStart + 21, confidence: 0.99 }]
            }
          })
        }
      }]
    });
  };
  const result = await detectNvidiaPii(
    text,
    ["person", "email"],
    0.3,
    apiKey,
    fetcher
  );
  assert.equal(url, "https://integrate.api.nvidia.com/v1/chat/completions");
  assert.equal(headers?.get("authorization"), `Bearer ${apiKey}`);
  assert.equal(body?.model, "fastino/gliner2-pii");
  assert.deepEqual(body?.labels, ["person", "email"]);
  assert.equal(body?.threshold, 0.3);
  assert.equal(body?.include_confidence, true);
  assert.equal(body?.include_spans, true);
  assert.equal(body?.flat_ner, true);
  assert.equal(body?.stream, false);
  assert.equal(JSON.stringify(body).includes(apiKey), false);
  assert.deepEqual(result.entities.map(entity => entity.label), ["person", "email"]);
  assert.equal(result.redactedText, "Contact 👋 [PERSON] at [EMAIL].");
});

test("GLiNER2 PII rejects spans that do not align to submitted text", async () => {
  const fetcher: typeof fetch = async () => mockResponse({
    choices: [{
      message: {
        content: JSON.stringify({
          entities: { email: [{ text: "wrong@example.test", start: 8, end: 22, confidence: 0.9 }] }
        })
      }
    }]
  });
  await assert.rejects(
    () => detectNvidiaPii("Contact jane@example.test", ["email"], 0.3, apiKey, fetcher),
    (error: unknown) => error instanceof NvidiaSpecialistProviderError && error.code === "NVIDIA_SPECIALIST_INVALID_RESPONSE"
  );
});

test("GLiNER2 PII rejects malformed extraction payloads and duplicate labels", async () => {
  let called = false;
  const fetcher: typeof fetch = async () => { called = true; return mockResponse({}); };
  await assert.rejects(
    () => detectNvidiaPii("Synthetic sample", ["email", "email"], 0.3, apiKey, fetcher),
    (error: unknown) => error instanceof NvidiaSpecialistProviderError && error.code === "NVIDIA_SPECIALIST_REQUEST_FAILED"
  );
  const malformed: typeof fetch = async () => mockResponse({ choices: [{ message: { content: "not-json" } }] });
  await assert.rejects(
    () => detectNvidiaPii("Synthetic sample", ["email"], 0.3, apiKey, malformed),
    (error: unknown) => error instanceof NvidiaSpecialistProviderError && error.code === "NVIDIA_SPECIALIST_INVALID_RESPONSE"
  );
  assert.equal(called, false);
});
