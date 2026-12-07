import assert from "node:assert/strict";
import test from "node:test";
import { generateNvidiaEmbeddings, NvidiaRetrievalError, rerankNvidiaPassages } from "./nvidia-retrieval.js";

const apiKey = "nvapi-abcdefghijklmnopqrstuvwxyz0123456789";
const mockResponse = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json" }
});

test("NVIDIA embeddings use the verified model, passage mode and official endpoint", async () => {
  let url = "";
  let headers: Headers | undefined;
  let body: Record<string, unknown> | undefined;
  const fetcher: typeof fetch = async (input, init) => {
    url = String(input);
    headers = new Headers(init?.headers);
    body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return mockResponse({
      object: "list",
      model: "nvidia/nemotron-3.5-embed-1b",
      data: [
        { object: "embedding", index: 1, embedding: [0.3, 0.4] },
        { object: "embedding", index: 0, embedding: [0.1, 0.2] }
      ]
    });
  };
  const result = await generateNvidiaEmbeddings(
    "nvidia/nemotron-3.5-embed-1b",
    ["First document", "Second document"],
    "passage",
    apiKey,
    fetcher
  );
  assert.equal(url, "https://integrate.api.nvidia.com/v1/embeddings");
  assert.equal(headers?.get("authorization"), `Bearer ${apiKey}`);
  assert.equal(body?.model, "nvidia/nemotron-3.5-embed-1b");
  assert.equal(body?.input_type, "passage");
  assert.deepEqual(body?.input, ["First document", "Second document"]);
  assert.deepEqual(result.embeddings, [[0.1, 0.2], [0.3, 0.4]]);
  assert.equal(result.provider, "nvidia-nim");
  assert.equal(JSON.stringify(body).includes(apiKey), false);
});

test("NVIDIA embeddings enforce query mode cardinality and specialist model allowlisting", async () => {
  let called = false;
  const fetcher: typeof fetch = async () => { called = true; return mockResponse({}); };
  await assert.rejects(
    () => generateNvidiaEmbeddings("nvidia/nemotron-3.5-embed-1b", ["one", "two"], "query", apiKey, fetcher),
    (error: unknown) => error instanceof NvidiaRetrievalError && error.code === "NVIDIA_REQUEST_FAILED"
  );
  await assert.rejects(
    () => generateNvidiaEmbeddings("nvidia/unverified-embed", ["one"], "passage", apiKey, fetcher),
    (error: unknown) => error instanceof NvidiaRetrievalError && error.code === "NVIDIA_RETRIEVAL_MODEL_NOT_SUPPORTED"
  );
  assert.equal(called, false);
});

test("NVIDIA reranking calls the verified retrieval endpoint and returns relevance order", async () => {
  let url = "";
  let body: Record<string, unknown> | undefined;
  const fetcher: typeof fetch = async (input, init) => {
    url = String(input);
    body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return mockResponse({
      rankings: [
        { index: 0, relevance_score: 0.12 },
        { index: 1, relevance_score: 0.91 }
      ]
    });
  };
  const result = await rerankNvidiaPassages(
    "nvidia/nemotron-3.5-rerank-8b",
    "How does SIDON protect credentials?",
    ["A general description", "The key is held in the OS keyring."],
    apiKey,
    fetcher
  );
  assert.equal(url, "https://ai.api.nvidia.com/v1/retrieval/nvidia/nemotron-3.5-rerank-8b/reranking");
  assert.deepEqual(body?.query, { text: "How does SIDON protect credentials?" });
  assert.deepEqual(body?.passages, [
    { text: "A general description" },
    { text: "The key is held in the OS keyring." }
  ]);
  assert.deepEqual(result.rankings.map(item => item.index), [1, 0]);
  assert.equal(result.rankings[0]?.relevanceScore, 0.91);
});

test("NVIDIA reranking rejects malformed, duplicate and out-of-range result indexes", async () => {
  for (const rankings of [
    [{ index: 0, relevance_score: 0.8 }],
    [{ index: 0, relevance_score: 0.8 }, { index: 0, relevance_score: 0.2 }],
    [{ index: 0, relevance_score: 0.8 }, { index: 3, relevance_score: 0.2 }]
  ]) {
    const fetcher: typeof fetch = async () => mockResponse({ rankings });
    await assert.rejects(
      () => rerankNvidiaPassages("nvidia/nemotron-3.5-rerank-8b", "query", ["one", "two"], apiKey, fetcher),
      (error: unknown) => error instanceof NvidiaRetrievalError && error.code === "NVIDIA_INVALID_RESPONSE"
    );
  }
});

test("NVIDIA retrieval errors map authentication, quota and rate limits without leaking provider diagnostics", async () => {
  for (const [status, code] of [
    [401, "NVIDIA_AUTHENTICATION_FAILED"],
    [402, "NVIDIA_QUOTA_OR_ACCESS"],
    [429, "NVIDIA_RATE_LIMITED"]
  ] as const) {
    const fetcher: typeof fetch = async () => mockResponse({ detail: "sensitive provider diagnostic" }, status);
    await assert.rejects(
      () => generateNvidiaEmbeddings("nvidia/nemotron-3.5-embed-1b", ["document"], "passage", apiKey, fetcher),
      (error: unknown) => error instanceof NvidiaRetrievalError
        && error.code === code
        && !error.message.includes("sensitive provider diagnostic")
    );
  }
});

test("NVIDIA retrieval rejects malformed credentials and non-JSON responses before accepting results", async () => {
  let called = false;
  const fetcher: typeof fetch = async () => { called = true; return mockResponse({}); };
  await assert.rejects(
    () => generateNvidiaEmbeddings("nvidia/nemotron-3.5-embed-1b", ["document"], "passage", "bad-key", fetcher),
    (error: unknown) => error instanceof NvidiaRetrievalError && error.code === "NVIDIA_CREDENTIAL_INVALID"
  );
  assert.equal(called, false);
  const nonJson: typeof fetch = async () => new Response("not json", { status: 200, headers: { "content-type": "text/plain" } });
  await assert.rejects(
    () => generateNvidiaEmbeddings("nvidia/nemotron-3.5-embed-1b", ["document"], "passage", apiKey, nonJson),
    (error: unknown) => error instanceof NvidiaRetrievalError && error.code === "NVIDIA_INVALID_RESPONSE"
  );
});
