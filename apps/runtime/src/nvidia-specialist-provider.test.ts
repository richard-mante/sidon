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
        { index: 1, embedding: Array.from({ length: 2048 }, () => 0.4) },
        { index: 0, embedding: Array.from({ length: 2048 }, () => 0.1) }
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
  assert.equal(result.dimensions, 2048);
  assert.equal(result.embeddings.length, 2);
  assert.equal(result.embeddings[0]?.[0], 0.1);
  assert.equal(result.embeddings[1]?.[0], 0.4);
});

test("NVIDIA embeddings support the verified 8B model and query mode", async () => {
  const fetcher: typeof fetch = async (_input, init) => {
    const request = JSON.parse(String(init?.body)) as Record<string, unknown>;
    assert.equal(request.model, "nvidia/nemotron-3.5-embed-8b");
    assert.equal(request.input_type, "query");
    return mockResponse({ data: [{ index: 0, embedding: Array.from({ length: 4096 }, () => 1) }] });
  };
  const result = await generateNvidiaEmbeddings(
    "nvidia/nemotron-3.5-embed-8b",
    ["How does SIDON retrieve knowledge?"],
    "query",
    apiKey,
    fetcher
  );
  assert.equal(result.inputType, "query");
  assert.equal(result.dimensions, 4096);
  assert.equal(result.embeddings[0]?.length, 4096);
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


test("NVIDIA specialist transport cancels oversized streamed responses before buffering them", async () => {
  let cancelled = false;
  const fetcher: typeof fetch = async () => new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(8 * 1024 * 1024 + 1));
      },
      cancel() {
        cancelled = true;
      }
    }),
    { headers: { "content-type": "application/json" } }
  );
  await assert.rejects(
    () => generateNvidiaEmbeddings("nvidia/nemotron-3.5-embed-1b", ["passage"], "passage", apiKey, fetcher),
    (error: unknown) => error instanceof NvidiaSpecialistProviderError && error.code === "NVIDIA_SPECIALIST_INVALID_RESPONSE"
  );
  assert.equal(cancelled, true);
});

test("NVIDIA embedding adapter enforces each model's documented native vector dimension", async () => {
  const invalid1B: typeof fetch = async () => mockResponse({
    data: [{ index: 0, embedding: Array.from({ length: 4096 }, () => 0.1) }]
  });
  const invalid8B: typeof fetch = async () => mockResponse({
    data: [{ index: 0, embedding: Array.from({ length: 2048 }, () => 0.1) }]
  });
  await assert.rejects(
    () => generateNvidiaEmbeddings("nvidia/nemotron-3.5-embed-1b", ["text"], "passage", apiKey, invalid1B),
    (error: unknown) => error instanceof NvidiaSpecialistProviderError && error.code === "NVIDIA_SPECIALIST_INVALID_RESPONSE"
  );
  await assert.rejects(
    () => generateNvidiaEmbeddings("nvidia/nemotron-3.5-embed-8b", ["text"], "passage", apiKey, invalid8B),
    (error: unknown) => error instanceof NvidiaSpecialistProviderError && error.code === "NVIDIA_SPECIALIST_INVALID_RESPONSE"
  );
});


test("GLiNER2 PII uses its documented hosted chat endpoint and returns validated character spans", async () => {
  const input = "Email jane@example.com.";
  const entity = { text: "jane@example.com", label: "email", start: 6, end: 22, score: 0.98 };
  let url = "";
  let headers: Headers | undefined;
  let body: Record<string, unknown> | undefined;
  const fetcher: typeof fetch = async (requestUrl, init) => {
    url = String(requestUrl);
    headers = new Headers(init?.headers);
    body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return mockResponse({
      id: "chatcmpl-test",
      object: "chat.completion",
      created: 1,
      model: "fastino/gliner2-pii",
      choices: [{
        index: 0,
        message: { role: "assistant", content: JSON.stringify({ entities: [entity] }) },
        finish_reason: "stop"
      }],
      usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 }
    });
  };
  const result = await detectNvidiaPii(
    "fastino/gliner2-pii",
    input,
    ["email", "phone_number"],
    { threshold: 0.3, chunkLength: 384, overlap: 128, flatNer: false, batchSize: 8 },
    apiKey,
    fetcher
  );
  assert.equal(url, "https://integrate.api.nvidia.com/v1/chat/completions");
  assert.equal(headers?.get("authorization"), `Bearer ${apiKey}`);
  assert.equal(body?.model, "fastino/gliner2-pii");
  assert.deepEqual(body?.messages, [{ role: "user", content: input }]);
  assert.deepEqual(body?.labels, ["email", "phone_number"]);
  assert.equal(body?.threshold, 0.3);
  assert.equal(body?.chunk_length, 384);
  assert.equal(body?.overlap, 128);
  assert.equal(body?.flat_ner, false);
  assert.equal(body?.batch_size, 8);
  assert.equal(body?.stream, false);
  assert.equal(JSON.stringify(body).includes(apiKey), false);
  assert.deepEqual(result.entities, [entity]);
  assert.equal(result.redactionApplied, false);
});

test("GLiNER2 PII rejects invalid spans and labels rather than returning unsafe offsets", async () => {
  const badSpan: typeof fetch = async () => mockResponse({
    model: "fastino/gliner2-pii",
    choices: [{
      message: {
        role: "assistant",
        content: JSON.stringify({ entities: [{ text: "other", label: "email", start: 6, end: 22, score: 0.9 }] })
      }
    }]
  });
  await assert.rejects(
    () => detectNvidiaPii(
      "fastino/gliner2-pii",
      "Email jane@example.com.",
      ["email"],
      { threshold: 0.3, chunkLength: 384, overlap: 128, flatNer: false, batchSize: 8 },
      apiKey,
      badSpan
    ),
    (error: unknown) => error instanceof NvidiaSpecialistProviderError && error.code === "NVIDIA_SPECIALIST_INVALID_RESPONSE"
  );

  let called = false;
  const fetcher: typeof fetch = async () => { called = true; return mockResponse({}); };
  await assert.rejects(
    () => detectNvidiaPii(
      "fastino/gliner2-pii",
      "Email jane@example.com.",
      ["not_a_supported_label"],
      { threshold: 0.3, chunkLength: 384, overlap: 128, flatNer: false, batchSize: 8 },
      apiKey,
      fetcher
    ),
    (error: unknown) => error instanceof NvidiaSpecialistProviderError && error.code === "NVIDIA_SPECIALIST_REQUEST_FAILED"
  );
  assert.equal(called, false);
});


test("GLiNER2 PII converts Unicode code-point spans to JavaScript UTF-16 offsets", async () => {
  const input = "😀 Email jane@example.com.";
  const fetcher: typeof fetch = async () => mockResponse({
    model: "fastino/gliner2-pii",
    choices: [{
      message: {
        role: "assistant",
        content: JSON.stringify({
          entities: [{ text: "jane@example.com", label: "email", start: 8, end: 24, score: 0.97 }]
        })
      }
    }]
  });
  const result = await detectNvidiaPii(
    "fastino/gliner2-pii",
    input,
    ["email"],
    { threshold: 0.3, chunkLength: 384, overlap: 128, flatNer: false, batchSize: 8 },
    apiKey,
    fetcher
  );
  assert.equal(input.slice(result.entities[0]!.start, result.entities[0]!.end), "jane@example.com");
  assert.equal(result.entities[0]?.start, 9);
  assert.equal(result.entities[0]?.end, 25);
});
