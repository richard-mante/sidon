import assert from "node:assert/strict";
import test from "node:test";
import { detectNvidiaPii, NvidiaPiiProviderError } from "./nvidia-pii-provider.js";

const apiKey = "nvapi-abcdefghijklmnopqrstuvwxyz0123456789";
const response = (content: string, status = 200) => new Response(JSON.stringify({
  choices: [{ message: { content } }]
}), { status, headers: { "content-type": "application/json" } });

test("GLiNER2 PII sends documented labels/options and returns sorted Unicode character spans", async () => {
  const text = "Contact jane@example.com today.";
  let url = "";
  let headers: Headers | undefined;
  let body: Record<string, unknown> | undefined;
  const fetcher: typeof fetch = async (input, init) => {
    url = String(input);
    headers = new Headers(init?.headers);
    body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return response(JSON.stringify({
      entities: {
        email: [{ text: "jane@example.com", start: 8, end: 24, confidence: 0.98 }]
      }
    }));
  };
  const result = await detectNvidiaPii(text, ["email", "phone_number"], apiKey, {}, fetcher);
  assert.equal(url, "https://integrate.api.nvidia.com/v1/chat/completions");
  assert.equal(headers?.get("authorization"), `Bearer ${apiKey}`);
  assert.equal(body?.model, "fastino/gliner2-pii");
  assert.deepEqual(body?.labels, ["email", "phone_number"]);
  assert.equal(body?.threshold, 0.3);
  assert.equal(body?.chunk_length, 384);
  assert.equal(body?.overlap, 128);
  assert.equal(body?.batch_size, 8);
  assert.equal(body?.stream, false);
  assert.equal(JSON.stringify(body).includes(apiKey), false);
  assert.deepEqual(result.entities, [{
    label: "email",
    text: "jane@example.com",
    start: 8,
    end: 24,
    confidence: 0.98
  }]);
});

test("GLiNER2 PII validates custom inference settings and rejects duplicate or unknown labels", async () => {
  let called = false;
  const fetcher: typeof fetch = async () => { called = true; return response(JSON.stringify({ entities: {} })); };
  const result = await detectNvidiaPii(
    "John lives in Accra.",
    ["person", "city"],
    apiKey,
    { threshold: 0.65, chunkLength: 512, overlap: 64, flatNer: true, batchSize: 4 },
    fetcher
  );
  assert.deepEqual(result.entities, []);
  await assert.rejects(
    () => detectNvidiaPii("text", ["email", "email"], apiKey, {}, fetcher),
    (error: unknown) => error instanceof NvidiaPiiProviderError && error.code === "NVIDIA_PII_REQUEST_FAILED"
  );
  await assert.rejects(
    () => detectNvidiaPii("text", ["not-a-label"], apiKey, {}, fetcher),
    (error: unknown) => error instanceof NvidiaPiiProviderError && error.code === "NVIDIA_PII_REQUEST_FAILED"
  );
  await assert.rejects(
    () => detectNvidiaPii("text", ["email"], apiKey, { chunkLength: 64, overlap: 64 }, fetcher),
    (error: unknown) => error instanceof NvidiaPiiProviderError && error.code === "NVIDIA_PII_REQUEST_FAILED"
  );
  assert.equal(called, true);
});

test("GLiNER2 PII rejects malformed spans instead of returning unsafe offsets", async () => {
  const fetcher: typeof fetch = async () => response(JSON.stringify({
    entities: { email: [{ text: "wrong", start: 8, end: 12, confidence: 0.9 }] }
  }));
  await assert.rejects(
    () => detectNvidiaPii("Contact jane@example.com", ["email"], apiKey, {}, fetcher),
    (error: unknown) => error instanceof NvidiaPiiProviderError && error.code === "NVIDIA_PII_INVALID_RESPONSE"
  );
});

test("GLiNER2 PII maps authentication, quota and rate-limit failures without leaking provider details", async () => {
  for (const [status, code] of [
    [401, "NVIDIA_PII_AUTHENTICATION_FAILED"],
    [402, "NVIDIA_PII_QUOTA_OR_ACCESS"],
    [429, "NVIDIA_PII_RATE_LIMITED"],
    [413, "NVIDIA_PII_REQUEST_TOO_LARGE"]
  ] as const) {
    const fetcher: typeof fetch = async () => new Response(JSON.stringify({ detail: "private provider response" }), {
      status,
      headers: { "content-type": "application/json" }
    });
    await assert.rejects(
      () => detectNvidiaPii("text", ["email"], apiKey, {}, fetcher),
      (error: unknown) => error instanceof NvidiaPiiProviderError
        && error.code === code
        && !error.message.includes("private provider response")
    );
  }
});

test("GLiNER2 PII rejects oversized text and invalid credentials before network access", async () => {
  let called = false;
  const fetcher: typeof fetch = async () => { called = true; return response(JSON.stringify({ entities: {} })); };
  await assert.rejects(
    () => detectNvidiaPii("x".repeat(16_385), ["email"], apiKey, {}, fetcher),
    (error: unknown) => error instanceof NvidiaPiiProviderError && error.code === "NVIDIA_PII_REQUEST_TOO_LARGE"
  );
  await assert.rejects(
    () => detectNvidiaPii("text", ["email"], "bad-key", {}, fetcher),
    (error: unknown) => error instanceof NvidiaPiiProviderError && error.code === "NVIDIA_PII_CREDENTIAL_INVALID"
  );
  assert.equal(called, false);
});
