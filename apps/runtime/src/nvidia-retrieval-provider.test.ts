import assert from "node:assert/strict";
import test from "node:test";
import {
  generateNvidiaEmbeddings,
  NvidiaRetrievalProviderError,
  rerankNvidiaPassages
} from "./nvidia-retrieval-provider.js";

const apiKey = "nvapi-abcdefghijklmnopqrstuvwxyz0123456789";
const jsonResponse = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json" }
});

test("NVIDIA Embed 1B returns ordered 2048-dimensional vectors using passage mode", async () => {
  let url = "";
  let headers: Headers | undefined;
  let body: Record<string, unknown> | undefined;
  const fetcher: typeof fetch = async (input, init) => {
    url = String(input);
    headers = new Headers(init?.headers);
    body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return jsonResponse({
      data: [
        { index: 1, embedding: Array.from({ length: 2048 }, () => 0.2) },
        { index: 0, embedding: Array.from({ length: 2048 }, () => 0.1) }
      ]
    });
  };
  const result = await generateNvidiaEmbeddings(
    "nvidia/nemotron-3.5-embed-1b",
    ["first passage", "second passage"],
    "passage",
    apiKey,
    fetcher
  );
  assert.equal(url, "https://integrate.api.nvidia.com/v1/embeddings");
  assert.equal(headers?.get("authorization"), `Bearer ${apiKey}`);
  assert.equal(body?.model, "nvidia/nemotron-3.5-embed-1b");
  assert.equal(body?.input_type, "passage");
  assert.equal(body?.modality, "text");
  assert.equal(JSON.stringify(body).includes(apiKey), false);
  assert.deepEqual(result.embeddings.map(item => item.index), [0, 1]);
  assert.equal(result.embeddings[0]?.vector.length, 2048);
});

test("NVIDIA Embed 8B validates its 4096-dimensional vectors and query mode", async () => {
  const fetcher: typeof fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    assert.equal(body.input_type, "query");
    return jsonResponse({ data: [{ index: 0, embedding: Array.from({ length: 4096 }, () => 0.1) }] });
  };
  const result = await generateNvidiaEmbeddings(
    "nvidia/nemotron-3.5-embed-8b",
    ["What is SIDON?"],
    "query",
    apiKey,
    fetcher
  );
  assert.equal(result.embeddings[0]?.vector.length, 4096);
  assert.equal(result.modelId, "nvidia/nemotron-3.5-embed-8b");
});

test("NVIDIA embedding supports batched queries and rejects malformed dimensions", async () => {
  let body: Record<string, unknown> | undefined;
  const fetcher: typeof fetch = async (_input, init) => {
    body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return jsonResponse({
      data: [
        { index: 1, embedding: Array.from({ length: 2048 }, () => 0.2) },
        { index: 0, embedding: Array.from({ length: 2048 }, () => 0.1) }
      ]
    });
  };
  const result = await generateNvidiaEmbeddings("nvidia/nemotron-3.5-embed-1b", ["one", "two"], "query", apiKey, fetcher);
  assert.equal(body?.input_type, "query");
  assert.equal(result.embeddings.length, 2);
  assert.deepEqual(result.embeddings.map(item => item.index), [0, 1]);

  const badDimensions: typeof fetch = async () => jsonResponse({ data: [{ index: 0, embedding: [0.1, 0.2] }] });
  await assert.rejects(
    () => generateNvidiaEmbeddings("nvidia/nemotron-3.5-embed-1b", ["one"], "passage", apiKey, badDimensions),
    (error: unknown) => error instanceof NvidiaRetrievalProviderError && error.code === "NVIDIA_RETRIEVAL_INVALID_RESPONSE"
  );
});

test("NVIDIA Rerank returns passage indexes ordered by descending relevance logit", async () => {
  let url = "";
  let body: Record<string, unknown> | undefined;
  const fetcher: typeof fetch = async (input, init) => {
    url = String(input);
    body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return jsonResponse({ rankings: [{ index: 1, logit: 4.2 }, { index: 0, logit: -0.4 }] });
  };
  const result = await rerankNvidiaPassages(
    "nvidia/nemotron-3.5-rerank-8b",
    "Which passage describes the project?",
    ["Unrelated weather report.", "SIDON is a founder AI operating environment."],
    apiKey,
    fetcher
  );
  assert.equal(url, "https://ai.api.nvidia.com/v1/retrieval/nvidia/nemotron-3.5-rerank-8b/reranking");
  assert.equal(body?.model, "nvidia/nemotron-3.5-rerank-8b");
  assert.equal(body?.truncate, "END");
  assert.equal(JSON.stringify(body).includes(apiKey), false);
  assert.deepEqual(body?.query, { text: "Which passage describes the project?" });
  assert.deepEqual(result.rankings.map(item => item.index), [1, 0]);
  assert.equal(result.rankings[0]?.logit, 4.2);
});

test("NVIDIA retrieval adapter rejects non-integrated models and invalid credentials", async () => {
  let called = false;
  const fetcher: typeof fetch = async () => { called = true; return jsonResponse({}); };
  await assert.rejects(
    () => generateNvidiaEmbeddings("nvidia/not-integrated", ["text"], "passage", apiKey, fetcher),
    (error: unknown) => error instanceof NvidiaRetrievalProviderError && error.code === "NVIDIA_RETRIEVAL_MODEL_NOT_SUPPORTED"
  );
  await assert.rejects(
    () => rerankNvidiaPassages("nvidia/nemotron-3.5-rerank-8b", "query", ["passage"], "bad-key", fetcher),
    (error: unknown) => error instanceof NvidiaRetrievalProviderError && error.code === "NVIDIA_RETRIEVAL_CREDENTIAL_INVALID"
  );
  assert.equal(called, false);
});

test("NVIDIA retrieval adapter maps access and rate-limit failures without leaking provider details", async () => {
  for (const [status, code] of [
    [402, "NVIDIA_RETRIEVAL_QUOTA_OR_ACCESS"],
    [429, "NVIDIA_RETRIEVAL_RATE_LIMITED"],
    [401, "NVIDIA_RETRIEVAL_AUTHENTICATION_FAILED"]
  ] as const) {
    const fetcher: typeof fetch = async () => jsonResponse({ detail: "private provider response" }, status);
    await assert.rejects(
      () => rerankNvidiaPassages("nvidia/nemotron-3.5-rerank-8b", "query", ["passage"], apiKey, fetcher),
      (error: unknown) => error instanceof NvidiaRetrievalProviderError
        && error.code === code
        && !error.message.includes("private provider response")
    );
  }
});
