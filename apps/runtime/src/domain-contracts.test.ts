import assert from "node:assert/strict";
import test from "node:test";
import {
  agentCapabilityProfileSchema,
  operationApprovalSchema,
  operationIntakeSchema,
  operationRecordSchema,
  operationTransitionSchema,
  skillDefinitionSchema,
  nvidiaFreeEndpoints,
  NVIDIA_LLM_API_REFERENCE_URL,
  NVIDIA_MULTIMODAL_API_REFERENCE_URL,
  NVIDIA_NEMOTRON_EMBED_1B_API_URL,
  NVIDIA_NEMOTRON_EMBED_8B_API_URL,
  NVIDIA_NEMOTRON_RERANK_8B_API_URL,
  NVIDIA_NEMOTRON_PARSE_API_URL,
  nvidiaEmbeddingCommandSchema,
  nvidiaRerankCommandSchema,
  nvidiaEmbeddingResultSchema,
  nvidiaRerankResultSchema
} from "@sidon/contracts";

const timestamp = "2026-12-05T00:00:00.000Z";
const digest = "a".repeat(64);

test("operation intake requires explicit organization and venture scope", () => {
  const valid = operationIntakeSchema.parse({
    scope: { organizationId: "founder", ventureId: "sandbox" },
    objective: "Prepare a technical research brief",
    category: "research",
    requestedBy: "founder"
  });
  assert.equal(valid.priority, "normal");
  assert.throws(() => operationIntakeSchema.parse({
    scope: { organizationId: "founder" },
    objective: "Missing venture scope",
    category: "research",
    requestedBy: "founder"
  }));
});

test("operation record pins a procedure and acceptance criteria", () => {
  const parsed = operationRecordSchema.parse({
    id: "00000000-0000-4000-8000-000000000001",
    scope: { organizationId: "founder", ventureId: "sandbox" },
    correlationId: "00000000-0000-4000-8000-000000000002",
    objective: "Review a proposed code change",
    category: "engineering",
    priority: "normal",
    risk: "moderate",
    status: "received",
    procedure: { procedureId: "engineering.code-review", version: "1.0.0" },
    acceptanceCriteria: [{
      id: "review-complete",
      description: "Review findings are recorded",
      verificationMethod: "independent_agent",
      evidenceType: "review"
    }],
    inputRefs: [],
    createdBy: "founder",
    createdAt: timestamp,
    updatedAt: timestamp,
    version: 1
  });
  assert.equal(parsed.acceptanceCriteria[0]?.mandatory, true);
});

test("approval decisions require an exact digest and decision attribution", () => {
  const base = {
    id: "00000000-0000-4000-8000-000000000001",
    operationId: "00000000-0000-4000-8000-000000000002",
    actionType: "production.deploy",
    payloadDigest: digest,
    requestedBy: "agent:release",
    requestedAt: timestamp,
    expiresAt: "2026-12-05T01:00:00.000Z",
    decision: "approved" as const
  };
  assert.equal(operationApprovalSchema.safeParse(base).success, false);
  assert.equal(operationApprovalSchema.safeParse({ ...base, decidedBy: "founder", decidedAt: timestamp }).success, true);
  assert.equal(operationApprovalSchema.safeParse({ ...base, expiresAt: "2026-12-05T02:00:00+02:00" }).success, false);
});

test("transition records optimistic version and reason", () => {
  const result = operationTransitionSchema.safeParse({
    operationId: "00000000-0000-4000-8000-000000000001",
    expectedVersion: 2,
    from: "planning",
    to: "awaiting_approval",
    actorId: "operations-manager",
    reason: "External deployment requires founder approval",
    occurredAt: timestamp
  });
  assert.equal(result.success, true);
});

test("skill definition requires provenance and an evaluation suite", () => {
  const result = skillDefinitionSchema.safeParse({
    id: "engineering.react-debugging",
    version: "1.0.0",
    name: "React debugging",
    description: "Diagnose and resolve React application defects",
    domain: "engineering",
    category: "specialist",
    lifecycle: "draft",
    competencies: ["component diagnosis", "state debugging"],
    inputContract: "engineering.issue.v1",
    outputContract: "engineering.patch-report.v1",
    procedureRefs: [],
    toolRefs: ["repository.read"],
    dependencyRefs: [],
    restrictions: ["No production deployment permission is implied"],
    evaluationSuiteRef: "evals/react-debugging.v1",
    provenance: [{ source: "SIDON-authored", license: "original", retrievedAt: timestamp }],
    contentDigest: digest,
    createdAt: timestamp
  });
  assert.equal(result.success, true);
});

test("agent profile keeps permission grants separate from skills", () => {
  const result = agentCapabilityProfileSchema.safeParse({
    agentId: "agent:engineering",
    profileVersion: 1,
    name: "Engineering specialist",
    role: "software-engineering",
    lifecycle: "proposed",
    scope: { organizationId: "founder", ventureIds: ["sandbox"], projectIds: [] },
    skills: [{ skillId: "engineering.react-debugging", skillVersion: "1.0.0", assignedAt: timestamp, assignedBy: "founder" }],
    knowledgeCollectionRefs: [],
    procedureRefs: [],
    toolRefs: ["repository.read"],
    permissionGrantRefs: [],
    learningObjectives: ["Improve regression detection"],
    budgetPolicyRef: "budget:default",
    createdBy: "founder",
    createdAt: timestamp,
    updatedAt: timestamp
  });
  assert.equal(result.success, true);
});

test("NVIDIA free endpoint catalogue contains all 37 entries with unique identifiers", () => {
  assert.equal(nvidiaFreeEndpoints.length, 37);
  assert.equal(new Set(nvidiaFreeEndpoints.map(model => model.id)).size, 37);
  assert.ok(nvidiaFreeEndpoints.every(model => model.lastVerifiedAt === "2026-12-07"));
});

test("NVIDIA chat API identifiers are explicitly verified against the official API reference", () => {
  const verified = nvidiaFreeEndpoints.filter(model => model.integrationStatus === "chat_api_verified");
  assert.equal(verified.length, 7);
  assert.ok(verified.every(model => model.apiOperation === "chat_completions"));
  assert.ok(verified.every(model => Boolean(model.apiModelId) && model.apiReferenceUrl === NVIDIA_LLM_API_REFERENCE_URL));
  assert.deepEqual(
    verified.map(model => model.apiModelId).sort(),
    [
      "nvidia/nemotron-3.5-bolt-e4b",
      "nvidia/nemotron-3.5-lightning-30b-a3b",
      "nvidia/nemotron-3-ultra-550b-a55b",
      "nvidia/llama-3.1-nemotron-safety-guard-8b-v3",
      "nvidia/riva-translate-4b-instruct-v2",
      "poolside/laguna-xs-2-1",
      "z-ai/glm-5.3-flash"
    ].sort()
  );
});

test("NVIDIA retrieval adapters are integrated against model-specific official API references", () => {
  const integrated = nvidiaFreeEndpoints.filter(model => model.integrationStatus === "specialist_api_integrated");
  assert.equal(integrated.length, 6);
  assert.deepEqual(
    integrated.map(model => model.apiModelId).sort(),
    [
      "nvidia/nemotron-3.5-embed-1b",
      "nvidia/nemotron-3.5-embed-8b",
      "nvidia/nemotron-3.5-rerank-8b",
      "moonshotai/kimi-k3.1-pro",
      "mistralai/mistral-large-4-1t-a52b",
      "minimaxai/minimax-m3.1-flash"
    ].sort()
  );
  assert.ok(integrated.some(model => model.apiReferenceUrl === NVIDIA_NEMOTRON_EMBED_1B_API_URL));
  assert.ok(integrated.some(model => model.apiReferenceUrl === NVIDIA_NEMOTRON_EMBED_8B_API_URL));
  assert.ok(integrated.some(model => model.apiReferenceUrl === NVIDIA_NEMOTRON_RERANK_8B_API_URL));
  assert.ok(integrated.some(model => model.apiModelId === "moonshotai/kimi-k3.1-pro"));
  assert.ok(integrated.some(model => model.apiModelId === "mistralai/mistral-large-4-1t-a52b"));
  assert.ok(integrated.some(model => model.apiModelId === "minimaxai/minimax-m3.1-flash"));
});

test("remaining verified NVIDIA specialist APIs are distinct from integrated adapters", () => {
  const specialists = nvidiaFreeEndpoints.filter(model => model.integrationStatus === "specialist_api_verified");
  assert.equal(specialists.length, 4);
  assert.ok(specialists.every(model => Boolean(model.apiOperation) && Boolean(model.apiModelId)));
  assert.ok(specialists.every(model => model.apiReferenceUrl === NVIDIA_MULTIMODAL_API_REFERENCE_URL));
});

test("self-hosted NVIDIA document parsing is not mislabeled as a hosted free API", () => {
  const parse = nvidiaFreeEndpoints.find(model => model.id === "nemotron-3-5-parse");
  assert.equal(parse?.integrationStatus, "specialist_api_pending");
  assert.equal(parse?.access, "Self-hosted NIM");
  assert.equal(parse?.apiOperation, "document_parsing");
  assert.equal(parse?.apiReferenceUrl, NVIDIA_NEMOTRON_PARSE_API_URL);
  assert.equal(parse?.apiModelId, undefined);
});

test("NVIDIA specialist models without verified endpoint references remain pending", () => {
  const specialists = nvidiaFreeEndpoints.filter(model => model.integrationStatus === "specialist_api_pending");
  assert.equal(specialists.length, 16);
  assert.ok(specialists.every(model => Boolean(model.apiOperation)));
  assert.equal(nvidiaFreeEndpoints.filter(model => model.integrationStatus === "catalogue_only").length, 4);
});


test("NVIDIA embedding contract requires venture scope, an allowed model and one query", () => {
  const valid = nvidiaEmbeddingCommandSchema.safeParse({
    scope: { organizationId: "founder", ventureId: "sandbox" },
    modelId: "nvidia/nemotron-3.5-embed-1b",
    input: ["What is SIDON?"],
    inputType: "query",
    apiKey: "nvapi-abcdefghijklmnopqrstuvwxyz0123456789"
  });
  assert.equal(valid.success, true);
  const invalid = nvidiaEmbeddingCommandSchema.safeParse({
    scope: { organizationId: "founder", ventureId: "sandbox" },
    modelId: "nvidia/nemotron-3.5-embed-1b",
    input: ["one", "two"],
    inputType: "query",
    apiKey: "nvapi-abcdefghijklmnopqrstuvwxyz0123456789"
  });
  assert.equal(invalid.success, false);
});

test("NVIDIA rerank contract requires the native credential and bounded passages", () => {
  const missingKey = nvidiaRerankCommandSchema.safeParse({
    scope: { organizationId: "founder", ventureId: "sandbox" },
    modelId: "nvidia/nemotron-3.5-rerank-8b",
    query: "What is SIDON?",
    passages: ["SIDON is a founder AI operating environment."]
  });
  assert.equal(missingKey.success, false);
  const valid = nvidiaRerankCommandSchema.safeParse({
    scope: { organizationId: "founder", ventureId: "sandbox" },
    modelId: "nvidia/nemotron-3.5-rerank-8b",
    query: "What is SIDON?",
    passages: ["SIDON is a founder AI operating environment."],
    apiKey: "nvapi-abcdefghijklmnopqrstuvwxyz0123456789"
  });
  assert.equal(valid.success, true);
});

test("NVIDIA retrieval result contracts validate vectors and relevance scores", () => {
  const embeddings = nvidiaEmbeddingResultSchema.safeParse({
    provider: "nvidia-nim",
    modelId: "nvidia/nemotron-3.5-embed-1b",
    inputType: "query",
    embeddings: [{ index: 0, vector: Array.from({ length: 2048 }, () => 0.1) }],
    completedAt: timestamp
  });
  const rankings = nvidiaRerankResultSchema.safeParse({
    provider: "nvidia-nim",
    modelId: "nvidia/nemotron-3.5-rerank-8b",
    rankings: [{ index: 0, logit: 1.4 }],
    completedAt: timestamp
  });
  assert.equal(embeddings.success, true);
  assert.equal(rankings.success, true);
});
