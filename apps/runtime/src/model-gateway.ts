import type { ModelProviderType } from "@sidon/contracts";
import { generateOllamaChat, type OllamaChatMessage } from "./ollama-provider.js";

export type ModelGatewayRequest = {
  providerType: ModelProviderType;
  modelId: string;
  messages: OllamaChatMessage[];
};

export type ModelGatewayResponse = {
  providerType: "ollama";
  modelId: string;
  content: string;
  completedAt: string;
};

export class ModelGatewayError extends Error {
  constructor(readonly code: "MODEL_PROVIDER_NOT_CONNECTED", message: string) {
    super(message);
    this.name = "ModelGatewayError";
  }
}

/**
 * Provider-neutral entry point for model inference.
 * New provider adapters must be added here only after their authentication,
 * capability and data-policy contracts are implemented.
 */
export async function generateModelResponse(request: ModelGatewayRequest, fetcher: typeof fetch = fetch): Promise<ModelGatewayResponse> {
  if (request.providerType !== "ollama") {
    throw new ModelGatewayError(
      "MODEL_PROVIDER_NOT_CONNECTED",
      "This provider is not connected to SIDON conversation inference yet. No cloud fallback was attempted."
    );
  }
  const result = await generateOllamaChat(request.modelId, request.messages, fetcher);
  return {
    providerType: result.provider,
    modelId: result.model,
    content: result.content,
    completedAt: result.completedAt
  };
}
