import assert from "node:assert/strict";
import test from "node:test";
import {
  modelProviderConnectionSchema,
  modelProviderConnectionCreateSchema,
  modelRecordSchema,
  modelRoutePolicySchema
} from "@sidon/contracts";
import { isRouteCandidateEligible, selectModelForTask } from "./index.js";

const now = "2026-12-07T00:00:00.000Z";

function model(overrides: Record<string, unknown> = {}) {
  return modelRecordSchema.parse({
    id: "ollama/qwen3:8b",
    providerType: "ollama",
    providerModelId: "qwen3:8b",
    publisher: "Qwen",
    name: "Qwen 3 8B",
    description: "Local general chat and reasoning model",
    capabilities: ["general_chat", "reasoning"],
    inputModalities: ["text"],
    outputModalities: ["text"],
    toolCalling: "unknown",
    structuredOutput: "unknown",
    streaming: "supported",
    deploymentModes: ["local"],
    accessClass: "local_only",
    availability: "available",
    source: "provider_discovery",
    lastVerifiedAt: now,
    ...overrides
  });
}

function connection(overrides: Record<string, unknown> = {}) {
  return modelProviderConnectionSchema.parse({
    id: "00000000-0000-4000-8000-000000000001",
    providerType: "ollama",
    displayName: "Local Ollama",
    connectionClass: "local",
    baseUrl: "http://127.0.0.1:11434",
    credentialMode: "none",
    hasCredential: false,
    dataPolicy: "local_only",
    status: "connected",
    createdAt: now,
    updatedAt: now,
    ...overrides
  });
}

test("local-only routing never selects a hosted model", () => {
  const hosted = connection({ providerType: "nvidia-nim", connectionClass: "hosted", baseUrl: "https://integrate.api.nvidia.com", credentialMode: "api_key", hasCredential: true, dataPolicy: "cloud_allowed" });
  const candidate = { model: model({ id: "nvidia/nemotron", providerType: "nvidia-nim", capabilities: ["general_chat", "reasoning"], deploymentModes: ["hosted"], accessClass: "free_endpoint" }), connection: hosted };
  const policy = modelRoutePolicySchema.parse({ taskType: "conversation", requiredCapabilities: ["general_chat"], dataPolicy: "local_only" });
  assert.equal(isRouteCandidateEligible(candidate, policy), false);
  assert.equal(selectModelForTask([candidate], policy).selected, null);
});

test("routing refuses to guess when multiple models are eligible", () => {
  const first = { model: model(), connection: connection() };
  const second = { model: model({ id: "ollama/llama3.2:3b", providerModelId: "llama3.2:3b", name: "Llama 3.2 3B" }), connection: connection({ id: "00000000-0000-4000-8000-000000000002", displayName: "Second Ollama connection" }) };
  const policy = modelRoutePolicySchema.parse({ taskType: "conversation", requiredCapabilities: ["general_chat"], dataPolicy: "local_only" });
  const result = selectModelForTask([first, second], policy);
  assert.equal(result.selected, null);
  assert.match(result.reason, /founder must select one/);
});

test("a preferred model is selected only when it meets capability and privacy constraints", () => {
  const candidate = { model: model(), connection: connection() };
  const policy = modelRoutePolicySchema.parse({ taskType: "conversation", requiredCapabilities: ["general_chat"], preferredModelId: "ollama/qwen3:8b", dataPolicy: "local_only" });
  assert.equal(selectModelForTask([candidate], policy).selected?.model.id, "ollama/qwen3:8b");
  const wrongTask = modelRoutePolicySchema.parse({ taskType: "coding", requiredCapabilities: ["coding"], preferredModelId: "ollama/qwen3:8b", dataPolicy: "local_only" });
  assert.equal(selectModelForTask([candidate], wrongTask).selected, null);
});

test("provider connection schema rejects remote hosted data on a local connection", () => {
  const result = modelProviderConnectionSchema.safeParse(connection({ dataPolicy: "cloud_allowed" }));
  assert.equal(result.success, false);
});

test("model catalogue schema requires verified source time and declared capabilities", () => {
  const valid = model();
  assert.equal(valid.providerModelId, "qwen3:8b");
  assert.equal(modelRecordSchema.safeParse({ ...valid, lastVerifiedAt: "not-a-date" }).success, false);
});

test("cloud-allowed policy may still use a local model", () => {
  const candidate = { model: model(), connection: connection() };
  const policy = modelRoutePolicySchema.parse({ taskType: "conversation", requiredCapabilities: ["general_chat"], dataPolicy: "cloud_allowed" });
  assert.equal(isRouteCandidateEligible(candidate, policy), true);
});

test("provider connection setup rejects secrets in renderer payloads", () => {
  const result = modelProviderConnectionCreateSchema.safeParse({
    providerType: "nvidia-nim",
    displayName: "NVIDIA NIM",
    connectionClass: "hosted",
    credentialMode: "api_key",
    dataPolicy: "cloud_allowed",
    apiKey: "must-not-be-accepted"
  });
  assert.equal(result.success, false);
});

test("Ollama connection setup is local-only and requires an endpoint", () => {
  const valid = modelProviderConnectionCreateSchema.safeParse({
    providerType: "ollama",
    displayName: "Local Ollama",
    connectionClass: "local",
    baseUrl: "http://127.0.0.1:11434",
    credentialMode: "none",
    dataPolicy: "local_only"
  });
  assert.equal(valid.success, true);
  const invalid = modelProviderConnectionCreateSchema.safeParse({
    providerType: "ollama",
    displayName: "Remote Ollama",
    connectionClass: "hosted",
    baseUrl: "https://models.example.com",
    credentialMode: "none",
    dataPolicy: "cloud_allowed"
  });
  assert.equal(invalid.success, false);
});
