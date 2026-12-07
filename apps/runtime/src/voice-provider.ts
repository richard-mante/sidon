import {
  localSpeechAudioSchema,
  localVoiceProviderDescriptorSchema,
  type LocalSpeechAudio,
  type LocalSpeechToTextProvider,
  type LocalTextToSpeechProvider,
  type LocalVoiceProviderDescriptor,
  type SpeechSynthesis,
  type SpeechTranscription
} from "@sidon/contracts";

const MAX_AUDIO_BYTES = 25 * 1024 * 1024;
const MAX_SYNTHESIS_CHARACTERS = 16_000;

export class VoiceProviderError extends Error {
  constructor(
    readonly code: "VOICE_PROVIDER_UNAVAILABLE" | "VOICE_PROVIDER_INVALID" | "VOICE_AUDIO_INVALID" | "VOICE_INPUT_TOO_LARGE",
    message: string
  ) {
    super(message);
    this.name = "VoiceProviderError";
  }
}

/** Registry for explicitly free, local speech engines. There is no hosted or paid fallback. */
export class LocalVoiceProviderRegistry {
  private readonly speechToText = new Map<string, LocalSpeechToTextProvider>();
  private readonly textToSpeech = new Map<string, LocalTextToSpeechProvider>();

  registerSpeechToText(provider: LocalSpeechToTextProvider): void {
    const parsed = localVoiceProviderDescriptorSchema.safeParse(provider.descriptor);
    if (!parsed.success || parsed.data.kind !== "speech_to_text") {
      throw new VoiceProviderError("VOICE_PROVIDER_INVALID", "Speech recognition must declare a valid free, local speech_to_text provider.");
    }
    this.speechToText.set(parsed.data.id, provider);
  }

  registerTextToSpeech(provider: LocalTextToSpeechProvider): void {
    const parsed = localVoiceProviderDescriptorSchema.safeParse(provider.descriptor);
    if (!parsed.success || parsed.data.kind !== "text_to_speech") {
      throw new VoiceProviderError("VOICE_PROVIDER_INVALID", "Speech synthesis must declare a valid free, local text_to_speech provider.");
    }
    this.textToSpeech.set(parsed.data.id, provider);
  }

  list(): LocalVoiceProviderDescriptor[] {
    return [
      ...[...this.speechToText.values()].map(provider => provider.descriptor),
      ...[...this.textToSpeech.values()].map(provider => provider.descriptor)
    ];
  }

  getSpeechToText(id: string): LocalSpeechToTextProvider {
    const provider = this.speechToText.get(id);
    if (!provider || provider.descriptor.status !== "available") {
      throw new VoiceProviderError("VOICE_PROVIDER_UNAVAILABLE", "No available local speech recognition provider is registered. No hosted or paid fallback was attempted.");
    }
    return provider;
  }

  getTextToSpeech(id: string): LocalTextToSpeechProvider {
    const provider = this.textToSpeech.get(id);
    if (!provider || provider.descriptor.status !== "available") {
      throw new VoiceProviderError("VOICE_PROVIDER_UNAVAILABLE", "No available local speech synthesis provider is registered. No hosted or paid fallback was attempted.");
    }
    return provider;
  }
}

export function validateLocalSpeechAudio(audio: LocalSpeechAudio): void {
  const parsed = localSpeechAudioSchema.safeParse({
    mimeType: audio.mimeType,
    sampleRate: audio.sampleRate,
    channels: audio.channels,
    durationMs: audio.durationMs
  });
  if (!parsed.success || !(audio.bytes instanceof Uint8Array) || audio.bytes.byteLength === 0) {
    throw new VoiceProviderError("VOICE_AUDIO_INVALID", "Speech input must be non-empty 16 kHz mono WAV audio.");
  }
  if (audio.bytes.byteLength > MAX_AUDIO_BYTES) {
    throw new VoiceProviderError("VOICE_INPUT_TOO_LARGE", "Speech input exceeds the 25 MiB in-memory processing limit.");
  }
}

export function validateSpeechSynthesisText(text: string): string {
  const normalized = text.trim();
  if (!normalized || normalized.length > MAX_SYNTHESIS_CHARACTERS) {
    throw new VoiceProviderError("VOICE_AUDIO_INVALID", "Speech synthesis text must contain between 1 and 16,000 characters.");
  }
  return normalized;
}

export type { SpeechSynthesis, SpeechTranscription };
