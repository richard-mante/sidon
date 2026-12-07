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
  NVIDIA_RETRIEVAL_API_REFERENCE_URL,
  NVIDIA_NEMOTRON_RERANK_1B_API_URL,
  NVIDIA_GLINER2_PII_API_REFERENCE_URL,
  NVIDIA_ISING_CALIBRATION_1_5_API_REFERENCE_URL,
  NVIDIA_RFD4_PROTEINA_API_REFERENCE_URL,
  NVIDIA_COSMOS3_NANO_API_REFERENCE_URL,
  NVIDIA_3D_BODY_POSE_API_REFERENCE_URL,
  NVIDIA_SYNTHETIC_VIDEO_DETECTOR_API_REFERENCE_URL,
  NVIDIA_ACTIVE_SPEAKER_DETECTION_API_REFERENCE_URL,
  NVIDIA_BNR_API_REFERENCE_URL,
  NVIDIA_STUDIO_VOICE_API_REFERENCE_URL,
  NVIDIA_STREAMPETR_API_REFERENCE_URL,
  nvidiaPiiDetectionCommandSchema,
  nvidiaIsingCalibrationCommandSchema,
  nvidiaBnrEnhanceCommandSchema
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
  const verified = nvidiaFreeEndpoints.filter(model => model.integrationStatus === "chat_api_integrated");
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

test("NVIDIA specialist API references are verified separately from chat completions", () => {
  const specialists = nvidiaFreeEndpoints.filter(model => model.integrationStatus === "specialist_api_integrated");
  assert.equal(specialists.length, 15);
  assert.ok(specialists.every(model => Boolean(model.apiOperation) && Boolean(model.apiModelId || model.apiFunctionId)));
  assert.ok(specialists.every(model => model.apiReferenceUrl === NVIDIA_MULTIMODAL_API_REFERENCE_URL || model.apiReferenceUrl === NVIDIA_RETRIEVAL_API_REFERENCE_URL || model.apiReferenceUrl === NVIDIA_NEMOTRON_RERANK_1B_API_URL || model.apiReferenceUrl === NVIDIA_GLINER2_PII_API_REFERENCE_URL || model.apiReferenceUrl === NVIDIA_ISING_CALIBRATION_1_5_API_REFERENCE_URL || model.apiReferenceUrl === NVIDIA_BNR_API_REFERENCE_URL));
});

test("verified-but-not-integrated NVIDIA endpoints carry explicit transport and invocation metadata", () => {
  const verified = nvidiaFreeEndpoints.filter(model => model.integrationStatus === "specialist_api_verified");
  assert.equal(verified.length, 7);
  assert.ok(verified.every(model => Boolean(model.apiOperation) && Boolean(model.apiReferenceUrl) && Boolean(model.apiTransport) && Boolean(model.apiEndpointUrl)));
  assert.ok(verified.every(model => model.apiTransport === "grpc" ? Boolean(model.apiFunctionId) : Boolean(model.apiModelId)));
  assert.ok(verified.some(model => model.apiReferenceUrl === NVIDIA_RFD4_PROTEINA_API_REFERENCE_URL));
  assert.ok(verified.some(model => model.apiReferenceUrl === NVIDIA_COSMOS3_NANO_API_REFERENCE_URL));
  assert.ok(verified.some(model => model.apiReferenceUrl === NVIDIA_3D_BODY_POSE_API_REFERENCE_URL));
  assert.ok(verified.some(model => model.apiReferenceUrl === NVIDIA_SYNTHETIC_VIDEO_DETECTOR_API_REFERENCE_URL));
  assert.ok(verified.some(model => model.apiReferenceUrl === NVIDIA_ACTIVE_SPEAKER_DETECTION_API_REFERENCE_URL));
  assert.ok(verified.some(model => model.apiReferenceUrl === NVIDIA_STUDIO_VOICE_API_REFERENCE_URL));
  assert.ok(verified.some(model => model.apiReferenceUrl === NVIDIA_STREAMPETR_API_REFERENCE_URL));
  assert.equal(nvidiaFreeEndpoints.find(model => model.id === "3d-body-pose")?.apiFunctionId, "254b3621-bb66-4b7b-9c89-621c352b4d91");
  assert.equal(nvidiaFreeEndpoints.find(model => model.id === "synthetic-video-detector")?.apiFunctionId, "847b6e53-0133-452d-ab85-d7acf3ace723");
  assert.equal(nvidiaFreeEndpoints.find(model => model.id === "active-speaker-detection")?.apiFunctionId, "f286f937-05c4-454b-8312-fba67a2a6fa7");
  assert.equal(nvidiaFreeEndpoints.find(model => model.id === "background-noise-removal")?.apiFunctionId, "c95bfe76-c553-4975-bc18-8ef9d6e2666b");
  assert.equal(nvidiaFreeEndpoints.find(model => model.id === "studio-voice")?.apiFunctionId, "3f0aeba3-6d91-4465-b8cc-2aef355186");
  assert.equal(nvidiaFreeEndpoints.find(model => model.id === "cosmos3-nano")?.apiEndpointUrl, "https://ai.api.nvidia.com/v1/cosmos/nvidia/cosmos3-nano");
  assert.equal(nvidiaFreeEndpoints.find(model => model.id === "rfd4-proteina")?.apiEndpointUrl, "https://health.api.nvidia.com/v1/biology/ipd/rfd4-proteina/generative");
  assert.equal(nvidiaFreeEndpoints.find(model => model.id === "streampetr")?.apiEndpointUrl, "https://ai.api.nvidia.com/v1/av/nvidia/streampetr");
});

test("NVIDIA specialist models without verified endpoint references remain pending", () => {
  const specialists = nvidiaFreeEndpoints.filter(model => model.integrationStatus === "specialist_api_pending");
  assert.equal(specialists.length, 4);
  assert.ok(specialists.every(model => Boolean(model.apiOperation)));
  assert.ok(specialists.every(model => !model.apiModelId && !model.apiFunctionId));
  assert.equal(nvidiaFreeEndpoints.filter(model => model.integrationStatus === "catalogue_only").length, 4);
});


test("Nemotron 3.5 Rerank 1B catalogue entry links its exact hosted API reference", () => {
  const model = nvidiaFreeEndpoints.find(entry => entry.id === "nemotron-3-5-rerank-1b");
  assert.equal(model?.integrationStatus, "specialist_api_integrated");
  assert.equal(model?.apiOperation, "reranking");
  assert.equal(model?.apiModelId, "nvidia/nemotron-3.5-rerank-1b");
  assert.equal(model?.apiReferenceUrl, NVIDIA_NEMOTRON_RERANK_1B_API_URL);
});


test("GLiNER2 PII is registered as an integrated, model-specific privacy detector", () => {
  const model = nvidiaFreeEndpoints.find(entry => entry.id === "gliner2-pii");
  assert.equal(model?.integrationStatus, "specialist_api_integrated");
  assert.equal(model?.apiOperation, "pii_detection");
  assert.equal(model?.apiModelId, "fastino/gliner2-pii");
  assert.equal(model?.apiReferenceUrl, NVIDIA_GLINER2_PII_API_REFERENCE_URL);
});


test("GLiNER2 PII contract requires explicit cloud consent and supplies bounded extraction defaults", () => {
  const result = nvidiaPiiDetectionCommandSchema.safeParse({
    modelId: "fastino/gliner2-pii",
    text: "Email jane@example.com.",
    labels: ["email"],
    apiKey: "nvapi-abcdefghijklmnopqrstuvwxyz0123456789",
    cloudConsent: true
  });
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.threshold, 0.3);
    assert.equal(result.data.chunkLength, 384);
    assert.equal(result.data.overlap, 128);
    assert.equal(result.data.flatNer, false);
    assert.equal(result.data.batchSize, 8);
  }
  assert.equal(nvidiaPiiDetectionCommandSchema.safeParse({
    modelId: "fastino/gliner2-pii",
    text: "Email jane@example.com.",
    labels: ["email"],
    apiKey: "nvapi-abcdefghijklmnopqrstuvwxyz0123456789",
    cloudConsent: false
  }).success, false);
  assert.equal(nvidiaPiiDetectionCommandSchema.safeParse({
    modelId: "fastino/gliner2-pii",
    text: "Email jane@example.com.",
    labels: ["email", "email"],
    apiKey: "nvapi-abcdefghijklmnopqrstuvwxyz0123456789",
    cloudConsent: true
  }).success, false);
});


test("Ising Calibration 1.5 is registered as a verified scientific-design specialist", () => {
  const model = nvidiaFreeEndpoints.find(entry => entry.id === "ising-calibration-1-5-31b");
  assert.equal(model?.integrationStatus, "specialist_api_integrated");
  assert.equal(model?.apiOperation, "scientific_design");
  assert.equal(model?.apiModelId, "nvidia/ising-calibration-1.5-31b");
  assert.equal(model?.apiReferenceUrl, NVIDIA_ISING_CALIBRATION_1_5_API_REFERENCE_URL);
});

test("Ising Calibration contract requires consent and uses documented generation defaults", () => {
  const result = nvidiaIsingCalibrationCommandSchema.safeParse({
    modelId: "nvidia/ising-calibration-1.5-31b",
    prompt: "Analyze the plot.",
    imageDataUrl: "data:image/png;base64,aGVsbG8=",
    apiKey: "nvapi-abcdefghijklmnopqrstuvwxyz0123456789",
    cloudConsent: true
  });
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.maxTokens, 8192);
    assert.equal(result.data.temperature, 0.2);
    assert.equal(result.data.topP, 1);
  }
  assert.equal(nvidiaIsingCalibrationCommandSchema.safeParse({
    modelId: "nvidia/ising-calibration-1.5-31b",
    prompt: "Analyze the plot.",
    imageDataUrl: "data:image/png;base64,aGVsbG8=",
    apiKey: "nvapi-abcdefghijklmnopqrstuvwxyz0123456789",
    cloudConsent: false
  }).success, false);
});


test("NVIDIA BNR is integrated as a gRPC audio model with the verified NVCF function", () => {
  const model = nvidiaFreeEndpoints.find(entry => entry.id === "background-noise-removal");
  assert.equal(model?.integrationStatus, "specialist_api_integrated");
  assert.equal(model?.apiOperation, "audio");
  assert.equal(model?.apiReferenceUrl, NVIDIA_BNR_API_REFERENCE_URL);
  assert.equal(model?.apiTransport, "grpc");
  assert.equal(model?.apiEndpointUrl, "grpcs://grpc.nvcf.nvidia.com:443");
  assert.equal(model?.apiFunctionId, "c95bfe76-c553-4975-bc18-8ef9d6e2666b");
});

test("NVIDIA BNR command contract requires explicit consent and bounds intensity", () => {
  const result = nvidiaBnrEnhanceCommandSchema.safeParse({
    modelId: "background-noise-removal",
    dataRoot: "/home/user/.local/share/sidon",
    inputPath: "/home/user/.local/share/sidon/tmp/input.wav",
    outputPath: "/home/user/.local/share/sidon/artifacts/output.wav",
    apiKey: "nvapi-abcdefghijklmnopqrstuvwxyz0123456789",
    cloudConsent: true
  });
  assert.equal(result.success, true);
  if (result.success) assert.equal(result.data.intensityRatio, 1);
  assert.equal(nvidiaBnrEnhanceCommandSchema.safeParse({
    modelId: "background-noise-removal",
    dataRoot: "/home/user/.local/share/sidon",
    inputPath: "/home/user/.local/share/sidon/tmp/input.wav",
    outputPath: "/home/user/.local/share/sidon/artifacts/output.wav",
    apiKey: "nvapi-abcdefghijklmnopqrstuvwxyz0123456789",
    cloudConsent: false
  }).success, false);
});
