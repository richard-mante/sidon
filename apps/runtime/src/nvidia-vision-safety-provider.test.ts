import assert from "node:assert/strict";
import test from "node:test";
import {
  analyzeNvidiaImage,
  analyzeNvidiaIsingCalibrationPlot,
  classifyNvidiaContentSafety,
  NvidiaSpecialistProviderError,
  parseNvidiaDocumentPage
} from "./nvidia-vision-safety-provider.js";

const apiKey = `nvapi-${"b".repeat(48)}`;
const pngBytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);
const pngDataUrl = `data:image/png;base64,${pngBytes.toString("base64")}`;
const mockResponse = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json" }
});

test("Nemotron Parse submits one validated page image as multipart form data", async () => {
  let url = "";
  let headers: Headers | undefined;
  let form: FormData | undefined;
  const fetcher: typeof fetch = async (input, init) => {
    url = String(input);
    headers = new Headers(init?.headers);
    form = init?.body as FormData;
    return mockResponse({
      content: "# Invoice\n\n| Item | Total |\n|---|---:|\n| Hosting | $20 |",
      finish_reason: "stop",
      usage: { output_tokens: 72 }
    });
  };
  const result = await parseNvidiaDocumentPage("nvidia/nemotron-3.5-parse", pngDataUrl, apiKey, fetcher);
  assert.equal(url, "https://ai.api.nvidia.com/v1/retrieval/nvidia/nemotron-3.5-parse/parse");
  assert.equal(headers?.get("authorization"), `Bearer ${apiKey}`);
  assert.equal(headers?.has("content-type"), false);
  assert.equal(form?.get("document") instanceof Blob, true);
  assert.equal((form?.get("document") as Blob).type, "image/png");
  const options = form?.get("options") as Blob;
  assert.deepEqual(JSON.parse(await options.text()), { decoding: { max_output_tokens: 4096 } });
  assert.match(result.markdown, /Invoice/);
  assert.equal(result.outputTokens, 72);
  assert.equal(result.finishReason, "stop");
});

test("Nemotron Parse rejects malformed images and unverified parser models before network access", async () => {
  let called = false;
  const fetcher: typeof fetch = async () => { called = true; return mockResponse({}); };
  await assert.rejects(
    () => parseNvidiaDocumentPage("nvidia/unverified-parser", pngDataUrl, apiKey, fetcher),
    (error: unknown) => error instanceof NvidiaSpecialistProviderError && error.code === "NVIDIA_SPECIALIST_MODEL_NOT_SUPPORTED"
  );
  await assert.rejects(
    () => parseNvidiaDocumentPage("nvidia/nemotron-3.5-parse", "data:image/png;base64,SGVsbG8=", apiKey, fetcher),
    (error: unknown) => error instanceof NvidiaSpecialistProviderError && error.code === "NVIDIA_SPECIALIST_INVALID_IMAGE"
  );
  assert.equal(called, false);
});

test("PaliGemma receives one text question and one inline image", async () => {
  let url = "";
  let body: Record<string, unknown> | undefined;
  const fetcher: typeof fetch = async (input, init) => {
    url = String(input);
    body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return mockResponse({ choices: [{ message: { content: "The image shows a simple line chart." } }] });
  };
  const result = await analyzeNvidiaImage(
    "google/paligemma",
    "Describe the chart in this image.",
    pngDataUrl,
    apiKey,
    fetcher
  );
  assert.equal(url, "https://ai.api.nvidia.com/v1/vlm/google/paligemma");
  assert.equal(body?.max_tokens, 1024);
  const messages = body?.messages as Array<{ role: string; content: Array<{ type: string; text?: string; image_url?: { url: string } }> }>;
  assert.equal(messages.length, 1);
  assert.equal(messages[0]?.role, "user");
  assert.equal(messages[0]?.content[0]?.text, "Describe the chart in this image.");
  assert.equal(messages[0]?.content[1]?.type, "image_url");
  assert.match(messages[0]?.content[1]?.image_url?.url ?? "", /^data:image\/png;base64,/);
  assert.equal(result.content, "The image shows a simple line chart.");
});

test("Nemotron Content Safety parses user and response safety labels and categories", async () => {
  let body: Record<string, unknown> | undefined;
  const fetcher: typeof fetch = async (_input, init) => {
    body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return mockResponse({
      choices: [{
        message: {
          content: "User Safety: safe\nResponse Safety: unsafe\nSafety Categories: Violence, Criminal Planning"
        }
      }]
    });
  };
  const result = await classifyNvidiaContentSafety(
    "nvidia/nemotron-3-5-content-safety",
    "How can I keep my account secure?",
    "An unsafe answer example.",
    apiKey,
    fetcher
  );
  assert.equal(body?.model, "nvidia/nemotron-3-5-content-safety");
  assert.deepEqual(body?.chat_template_kwargs, { request_categories: "/categories" });
  assert.equal(result.userSafety, "safe");
  assert.equal(result.responseSafety, "unsafe");
  assert.deepEqual(result.categories, ["Violence", "Criminal Planning"]);
});

test("Nemotron Content Safety rejects unrecognized classification output", async () => {
  const fetcher: typeof fetch = async () => mockResponse({
    choices: [{ message: { content: "The text appears mostly harmless." } }]
  });
  await assert.rejects(
    () => classifyNvidiaContentSafety(
      "nvidia/nemotron-3-5-content-safety",
      "A user message",
      undefined,
      apiKey,
      fetcher
    ),
    (error: unknown) => error instanceof NvidiaSpecialistProviderError && error.code === "NVIDIA_SPECIALIST_CLASSIFICATION_FAILED"
  );
});


test("Ising Calibration 1.5 uses its documented multimodal chat endpoint and bounded generation settings", async () => {
  let url = "";
  let headers: Headers | undefined;
  let body: Record<string, unknown> | undefined;
  const fetcher: typeof fetch = async (input, init) => {
    url = String(input);
    headers = new Headers(init?.headers);
    body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return mockResponse({ choices: [{ message: { role: "assistant", content: "The plot shows two resonance dips; expert review is required." } }] });
  };
  const result = await analyzeNvidiaIsingCalibrationPlot(
    "nvidia/ising-calibration-1.5-31b",
    "Analyze the calibration plot and identify the main features.",
    pngDataUrl,
    apiKey,
    { maxTokens: 8192, temperature: 0.2, topP: 1 },
    fetcher
  );
  assert.equal(url, "https://integrate.api.nvidia.com/v1/chat/completions");
  assert.equal(headers?.get("authorization"), `Bearer ${apiKey}`);
  assert.equal(body?.model, "nvidia/ising-calibration-1.5-31b");
  assert.equal(body?.max_tokens, 8192);
  assert.equal(body?.temperature, 0.2);
  assert.equal(body?.top_p, 1);
  assert.equal(body?.stream, false);
  const messages = body?.messages as Array<{ role: string; content: Array<{ type: string; text?: string; image_url?: { url: string } }> }>;
  assert.equal(messages[0]?.role, "user");
  assert.equal(messages[0]?.content[0]?.type, "image_url");
  assert.equal(messages[0]?.content[1]?.text, "Analyze the calibration plot and identify the main features.");
  assert.equal(result.content, "The plot shows two resonance dips; expert review is required.");
});

test("Ising Calibration rejects inline images that require the unimplemented NVCF asset upload flow", async () => {
  const largePng = Buffer.concat([
    pngBytes,
    Buffer.alloc(180 * 1024)
  ]);
  const largeDataUrl = `data:image/png;base64,${largePng.toString("base64")}`;
  let called = false;
  const fetcher: typeof fetch = async () => { called = true; return mockResponse({}); };
  await assert.rejects(
    () => analyzeNvidiaIsingCalibrationPlot(
      "nvidia/ising-calibration-1.5-31b",
      "Analyze this calibration plot.",
      largeDataUrl,
      apiKey,
      { maxTokens: 8192, temperature: 0.2, topP: 1 },
      fetcher
    ),
    (error: unknown) => error instanceof NvidiaSpecialistProviderError && error.code === "NVIDIA_SPECIALIST_INVALID_IMAGE"
  );
  assert.equal(called, false);
});


test("Ising Calibration polls NVIDIA's documented asynchronous status endpoint after HTTP 202", async () => {
  const requestId = "00000000-0000-4000-8000-000000000001";
  const calls: Array<{ url: string; method: string }> = [];
  const fetcher: typeof fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    calls.push({ url, method });
    if (method === "POST") {
      return new Response(JSON.stringify({ requestId }), {
        status: 202,
        headers: { "content-type": "application/json" }
      });
    }
    return mockResponse({
      choices: [{ message: { role: "assistant", content: "Calibration plot analysis completed." } }]
    });
  };
  const result = await analyzeNvidiaIsingCalibrationPlot(
    "nvidia/ising-calibration-1.5-31b",
    "Analyze this calibration plot.",
    pngDataUrl,
    apiKey,
    { maxTokens: 8192, temperature: 0.2, topP: 1 },
    fetcher
  );
  assert.deepEqual(calls, [
    { url: "https://integrate.api.nvidia.com/v1/chat/completions", method: "POST" },
    { url: `https://integrate.api.nvidia.com/v1/status/${requestId}`, method: "GET" }
  ]);
  assert.equal(result.content, "Calibration plot analysis completed.");
});
