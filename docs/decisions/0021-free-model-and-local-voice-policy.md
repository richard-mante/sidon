# ADR 0021 — Free-model-only inference and local-first voice

- **Status:** Accepted
- **Date:** 2026-12-07
- **Decision owners:** Founder

## Context

SIDON is a private founder operating environment. Model inference must not introduce subscriptions, paid model APIs or usage-based inference bills. Voice must preserve the same constraint and avoid silently sending microphone audio or transcripts to hosted services.

## Decision

1. SIDON uses only models and inference access that are free to use. Paid APIs, subscriptions, metered inference and paid fallbacks are out of scope.
2. Local downloadable models are preferred. Hosted endpoints may be used only when the specific endpoint is explicitly free, does not require a paid plan or billing commitment, and the user gives the required per-request consent.
3. A free tier's quotas, account eligibility and availability must be disclosed. Quota exhaustion or provider failure must fail closed; it must never trigger a paid provider or a hidden cloud fallback.
4. Model weights, runtime code, voice assets, datasets and redistribution rights have separate license obligations. Record and audit each relevant license before packaging or redistribution.
5. Voice STT and TTS are local-only for the first implementation. No audio or transcript is sent to a hosted speech service.
6. The initial voice interaction is explicit push-to-talk. No wake word, always-on microphone, or background capture is permitted without a later explicit founder decision.
7. Local speech providers are replaceable behind provider-neutral contracts. Audio bytes remain in process or in bounded local files; they must not be sent through the small runtime IPC frame.
8. If no compatible free local model is installed, voice capability is shown as unavailable with a clear setup path. SIDON must not simulate transcription or synthesis.

## Consequences

- Ollama remains the preferred local model runtime.
- whisper.cpp and Kokoro 82M ONNX remain benchmark candidates, not selected production dependencies.
- NVIDIA free endpoints may remain optional only while their exact access terms remain free; paid or billing-enabled endpoints are prohibited.
- Voice contracts require a local execution declaration, free cost class, model source and model/runtime license metadata.
- Benchmark quality, RAM use, latency and model licensing before downloading or enabling a provider.
