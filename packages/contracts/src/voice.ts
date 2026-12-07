import { z } from "zod";

export const localVoiceProviderKindSchema = z.enum(["speech_to_text", "text_to_speech"]);
export const localVoiceProviderStatusSchema = z.enum(["available", "unavailable", "loading", "error"]);

export const localVoiceProviderDescriptorSchema = z.object({
  id: z.string().trim().min(1).max(128),
  kind: localVoiceProviderKindSchema,
  displayName: z.string().trim().min(1).max(120),
  providerId: z.string().trim().min(1).max(128),
  modelId: z.string().trim().min(1).max(256),
  modelLicense: z.string().trim().min(1).max(120),
  modelSourceUrl: z.string().url().max(2048),
  runtimeLicense: z.string().trim().min(1).max(120),
  execution: z.literal("local"),
  costClass: z.literal("free"),
  status: localVoiceProviderStatusSchema,
  supportsCancellation: z.boolean(),
  supportsStreaming: z.boolean()
}).strict();

export const localVoiceProviderListSchema = z.object({
  providers: z.array(localVoiceProviderDescriptorSchema).max(20)
}).strict();

export const localSpeechAudioSchema = z.object({
  mimeType: z.literal("audio/wav"),
  sampleRate: z.literal(16_000),
  channels: z.literal(1),
  durationMs: z.number().int().positive().max(120_000)
}).strict();

export type LocalVoiceProviderDescriptor = z.infer<typeof localVoiceProviderDescriptorSchema>;
export type LocalVoiceProviderKind = z.infer<typeof localVoiceProviderKindSchema>;
export type LocalSpeechAudioMetadata = z.infer<typeof localSpeechAudioSchema>;

/** Audio bytes remain in-process; never serialize them through the 64 KiB runtime IPC frame. */
export type LocalSpeechAudio = LocalSpeechAudioMetadata & { bytes: Uint8Array };
export type SpeechTranscription = { text: string; language?: string; durationMs: number };
export type SpeechSynthesis = { bytes: Uint8Array; mimeType: "audio/wav"; sampleRate: number; durationMs: number };

export interface LocalSpeechToTextProvider {
  readonly descriptor: LocalVoiceProviderDescriptor & { kind: "speech_to_text" };
  transcribe(audio: LocalSpeechAudio, signal?: AbortSignal): Promise<SpeechTranscription>;
}

export interface LocalTextToSpeechProvider {
  readonly descriptor: LocalVoiceProviderDescriptor & { kind: "text_to_speech" };
  synthesize(text: string, signal?: AbortSignal): Promise<SpeechSynthesis>;
}
