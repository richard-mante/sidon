import assert from "node:assert/strict";
import { test } from "node:test";
import type { LocalSpeechToTextProvider, LocalTextToSpeechProvider } from "@sidon/contracts";
import { LocalVoiceProviderRegistry, validateLocalSpeechAudio, validateSpeechSynthesisText, VoiceProviderError } from "./voice-provider.js";

const sttDescriptor = {
  id: "whisper.cpp-base",
  kind: "speech_to_text" as const,
  displayName: "Whisper.cpp Base",
  providerId: "whisper.cpp",
  modelId: "base",
  modelLicense: "MIT",
  modelSourceUrl: "https://github.com/ggml-org/whisper.cpp",
  runtimeLicense: "MIT",
  execution: "local" as const,
  costClass: "free" as const,
  status: "available" as const,
  supportsCancellation: true,
  supportsStreaming: false
};

const ttsDescriptor = {
  ...sttDescriptor,
  id: "kokoro-82m-q8",
  kind: "text_to_speech" as const,
  displayName: "Kokoro 82M Q8",
  providerId: "kokoro-onnx",
  modelId: "onnx-community/Kokoro-82M-v1.0-ONNX",
  modelLicense: "Apache-2.0",
  modelSourceUrl: "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX",
  runtimeLicense: "MIT",
  supportsStreaming: true
};

test("registry lists only registered local free providers", () => {
  const registry = new LocalVoiceProviderRegistry();
  const stt: LocalSpeechToTextProvider = {
    descriptor: sttDescriptor,
    async transcribe() { return { text: "hello SIDON", durationMs: 800 }; }
  };
  const tts: LocalTextToSpeechProvider = {
    descriptor: ttsDescriptor,
    async synthesize() { return { bytes: new Uint8Array([1, 2, 3]), mimeType: "audio/wav", sampleRate: 24_000, durationMs: 900 }; }
  };
  registry.registerSpeechToText(stt);
  registry.registerTextToSpeech(tts);
  assert.deepEqual(registry.list().map(item => item.id).sort(), ["kokoro-82m-q8", "whisper.cpp-base"]);
  assert.equal(registry.getSpeechToText(sttDescriptor.id), stt);
  assert.equal(registry.getTextToSpeech(ttsDescriptor.id), tts);
});

test("registry rejects hosted or paid voice providers", () => {
  const registry = new LocalVoiceProviderRegistry();
  const paid = { ...sttDescriptor, execution: "hosted", costClass: "paid" } as unknown as LocalSpeechToTextProvider["descriptor"];
  const provider = { descriptor: paid, async transcribe() { return { text: "", durationMs: 0 }; } } as LocalSpeechToTextProvider;
  assert.throws(() => registry.registerSpeechToText(provider), (error: unknown) =>
    error instanceof VoiceProviderError && error.code === "VOICE_PROVIDER_INVALID");
});

test("missing providers fail closed without hosted or paid fallback", () => {
  const registry = new LocalVoiceProviderRegistry();
  assert.throws(() => registry.getSpeechToText("missing"), (error: unknown) =>
    error instanceof VoiceProviderError && error.code === "VOICE_PROVIDER_UNAVAILABLE" && error.message.includes("No hosted or paid fallback"));
});

test("audio validation requires bounded mono 16 kHz WAV data", () => {
  validateLocalSpeechAudio({ mimeType: "audio/wav", sampleRate: 16_000, channels: 1, durationMs: 500, bytes: new Uint8Array([1, 2]) });
  assert.throws(() => validateLocalSpeechAudio({ mimeType: "audio/webm" as "audio/wav", sampleRate: 16_000, channels: 1, durationMs: 500, bytes: new Uint8Array([1]) }));
  assert.throws(() => validateLocalSpeechAudio({ mimeType: "audio/wav", sampleRate: 48_000 as 16_000, channels: 2 as 1, durationMs: 500, bytes: new Uint8Array([1]) }));
  assert.throws(() => validateLocalSpeechAudio({ mimeType: "audio/wav", sampleRate: 16_000, channels: 1, durationMs: 500, bytes: new Uint8Array() }));
});

test("speech synthesis text is normalized and bounded", () => {
  assert.equal(validateSpeechSynthesisText("  Hello SIDON  "), "Hello SIDON");
  assert.throws(() => validateSpeechSynthesisText("  "));
  assert.throws(() => validateSpeechSynthesisText("x".repeat(16_001)));
});
