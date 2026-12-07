import type {
  ModelCapability,
  ModelDataPolicy,
  ModelProviderConnection,
  ModelRecord,
  ModelTask,
  ModelRoutePolicy
} from "@sidon/contracts";

export type ModelRouteCandidate = {
  model: ModelRecord;
  connection: ModelProviderConnection;
};

export type ModelRouteDecision =
  | { selected: ModelRouteCandidate; reason: string; fallbackCandidates: ModelRouteCandidate[] }
  | { selected: null; reason: string; fallbackCandidates: [] };

const taskCapabilities: Record<ModelTask, ModelCapability[]> = {
  conversation: ["general_chat"],
  planning: ["reasoning"],
  coding: ["coding"],
  agentic_coding: ["agentic_coding", "tool_calling"],
  knowledge_embedding: ["embeddings"],
  knowledge_reranking: ["reranking"],
  document_ingestion: ["document_parsing"],
  vision_analysis: ["vision_understanding"],
  image_generation: ["image_generation"],
  video_analysis: ["video_understanding"],
  video_generation: ["video_generation"],
  speech_transcription: ["speech_to_text"],
  speech_generation: ["text_to_speech"],
  translation: ["translation"],
  content_safety: ["safety_classification"],
  pii_detection: ["pii_detection"],
  structured_prediction: ["structured_prediction"],
  audio_enhancement: ["audio_enhancement"],
  scientific_design: ["scientific_design"],
  body_pose: ["body_pose"],
  autonomous_driving_perception: ["autonomous_driving_perception"]
};

export function requiredCapabilitiesForTask(task: ModelRoutePolicy["taskType"]): ModelCapability[] {
  return taskCapabilities[task] ?? [];
}

export function modelMatchesDataPolicy(
  connection: ModelProviderConnection,
  policy: ModelDataPolicy
): boolean {
  if (policy === "local_only") return connection.connectionClass === "local" && connection.dataPolicy === "local_only";
  return connection.status === "connected" && (connection.connectionClass === "local" || connection.dataPolicy === "cloud_allowed");
}

export function isRouteCandidateEligible(
  candidate: ModelRouteCandidate,
  policy: ModelRoutePolicy
): boolean {
  if (candidate.connection.status !== "connected") return false;
  if (!modelMatchesDataPolicy(candidate.connection, policy.dataPolicy)) return false;
  if (candidate.model.availability !== "available" && candidate.model.availability !== "preview") return false;
  if (!policy.requiredCapabilities.every(capability => candidate.model.capabilities.includes(capability))) return false;
  if (!requiredCapabilitiesForTask(policy.taskType).every(capability => candidate.model.capabilities.includes(capability))) return false;
  return true;
}

/**
 * Selects only from explicitly connected, policy-compatible models.
 * It deliberately refuses to guess when multiple eligible models exist.
 * Fallback candidates are returned for inspection but are never silently used.
 */
export function selectModelForTask(
  candidates: ModelRouteCandidate[],
  policy: ModelRoutePolicy
): ModelRouteDecision {
  const eligible = candidates.filter(candidate => isRouteCandidateEligible(candidate, policy));
  if (policy.preferredModelId) {
    const preferred = eligible.find(candidate => candidate.model.id === policy.preferredModelId);
    if (!preferred) {
      return { selected: null, reason: "The selected model is unavailable or does not satisfy the task and data policy.", fallbackCandidates: [] };
    }
    return {
      selected: preferred,
      reason: "Selected the founder's preferred model because it satisfies the required capabilities and data policy.",
      fallbackCandidates: policy.allowFallback ? eligible.filter(candidate => candidate.model.id !== preferred.model.id) : []
    };
  }
  if (eligible.length === 1) {
    return { selected: eligible[0]!, reason: "Only one connected model satisfies the task and data policy.", fallbackCandidates: [] };
  }
  if (eligible.length === 0) {
    return { selected: null, reason: "No connected model satisfies the task capabilities and data policy.", fallbackCandidates: [] };
  }
  return { selected: null, reason: "Multiple models are eligible. The founder must select one or define an explicit routing preference.", fallbackCandidates: [] };
}
