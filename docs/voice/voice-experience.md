# SIDON Voice Experience

**Status:** Proposed capability and research direction.  
**Product goal:** A natural, responsive voice interface to the same SIDON intelligence and operating system—not a separate chatbot.

## Experience principles

- Conversational rather than command-line-like.
- Low perceived latency, streaming responses, natural pauses and interruption support.
- Contextual: understands the current venture, task, conversation and recent events, while confirming ambiguous targets.
- Action-capable but governed: voice can initiate work, inspect status and prepare actions; consequential actions still require explicit approval.
- Consistent across desktop and mobile.
- User-controllable privacy: clear microphone state, explicit permissions, mute/stop controls, retention settings and no covert recording.

## Interaction modes

1. **Push-to-talk:** reliable default for mobile and initial desktop release.
2. **In-app conversation:** user starts a voice session and speaks naturally; SIDON can be interrupted.
3. **Wake word:** optional later capability on supported devices, only when the user explicitly enables it and understands OS/background limitations.
4. **Call-style session:** full-screen audio conversation within the SIDON app.
5. **Optional phone-number access:** future telephony integration; not required for initial voice.

## Example conversations

- “SIDON, give me the morning briefing.” — spoken summary of priorities, completed work, risks, approvals and important venture events.
- “How are the research agents progressing?” — current run status, blockers and evidence gaps.
- “Ask the engineering agents to compare these two approaches.” — creates a scoped task and confirms its venture and deliverable.
- “Pause the launch workflow.” — resolves the target workflow, checks permissions and pauses if allowed.
- “Prepare the announcement, but don't publish it.” — creates a draft only.
- “Approve that deployment.” — SIDON reads back the exact target, environment, version and consequences; approval requires a clear confirmation flow and any configured step-up authentication.

## Voice system architecture

Separate voice transport from SIDON's domain and workflow logic.

- **Audio client:** microphone capture, speaker playback, audio focus, device route changes, mute and session lifecycle.
- **Voice session gateway:** authenticated session creation, ephemeral client credentials, rate limits, session policy and provider abstraction.
- **Speech layer:** realtime speech-to-speech where appropriate; optional chained speech-to-text → SIDON workflow → text-to-speech for auditable or local processing.
- **Conversation manager:** shared conversation IDs, turn state, context retrieval, handoff to specialist agents and interruption recovery.
- **Intent/action layer:** converts utterances into typed requests, resolves entities and venture scope, and asks clarifying questions when needed.
- **Policy and tool broker:** the same external policy enforcement used by text and desktop interactions. Models never grant themselves permissions.
- **Speech output:** configurable voice, speaking rate, verbosity and response style; voice identity must be licensed/authorized for use.
- **Observability:** record transcript and event metadata according to user settings; never assume raw audio should be retained.

## Voice action safety

Voice input is not a privileged authorization channel.

- Low-risk actions may proceed within existing agent permissions.
- Ambiguous commands require clarification.
- Destructive or external actions require explicit confirmation.
- High-risk actions require review of a structured action summary and may require device authentication.
- Voice biometrics alone must not approve purchases, deployments, messages, credential changes or other consequential actions.
- Spoken confirmation must be bound to the exact pending action; if the payload changes, ask again.
- The user can interrupt speech or cancel an in-progress action at any time where cancellation is still safe.

## Voice quality requirements

- Fast first response and incremental audio playback.
- Barge-in: user can interrupt SIDON; the assistant stops speaking and preserves the point of interruption.
- Turn detection tuned to avoid cutting off slower speakers or reacting to background noise.
- Echo cancellation, noise handling, Bluetooth/headset routing and reconnect behavior.
- Transcript visibility and correction when recognition is uncertain.
- Fallback to text or push-to-talk when network, microphone or provider is unavailable.
- Clear indication when a response is generated locally versus remotely, where applicable.

## Voice persona

SIDON should sound composed, intelligent, warm, concise and confident without pretending to be human. It should feel like an experienced technical operations partner.

- Speak naturally, not in long essays.
- Lead with the answer, then give details when asked.
- Be transparent about uncertainty and distinguish verified facts from assumptions.
- Do not claim a task is complete until the runtime confirms it.
- Use concise acknowledgements for routine actions and meaningful read-backs for consequential actions.
- Support configurable voice choices; use licensed/authorized voices rather than unauthorized cloning.

## Initial technical strategy

Keep a provider-neutral voice-provider contract. Benchmark only free, locally executable speech components:
- Chained local STT + existing SIDON conversation workflow + local TTS for strict control and transcript inspection.
- Keep STT/TTS behind replaceable provider contracts; no hosted speech provider or paid fallback.

Voice STT/TTS providers execute locally and receive no hosted API credentials. Voice text is submitted through the existing authenticated conversation path and the same policy-aware tool broker as other interfaces. Model selection must comply with ADR 0021: free access only, with local inference preferred and no paid fallback.

## Research references and lessons

### OpenVoiceOS (OVOS)
- Reference: https://openvoiceos.github.io/beta-technical-manual/architecture-overview/
- Reference: https://github.com/OpenVoiceOS/OpenVoiceOS
- Lesson: voice systems benefit from small replaceable services, a message bus, plugin contracts, skills and hardware abstraction. SIDON should borrow modularity and device separation, not copy its legacy stack wholesale.

### Leon
- Reference: https://github.com/leon-ai/leon
- Lesson: personal assistant experience can combine tools, layered memory, skills and step-by-step task execution. Treat preview work as research, not production dependency.

### Home Assistant Assist
- Reference: https://www.home-assistant.io/voice_control/
- Reference: https://www.home-assistant.io/voice_control/voice_remote_local_assistant
- Lesson: a voice pipeline should separate wake word, speech recognition, conversation agent and speech output. Local processing can preserve privacy.

### Realtime speech agent patterns
- Reference: https://developers.openai.com/api/docs/guides/voice-agents
- Reference: https://developers.openai.com/api/docs/guides/realtime
- Reference: https://developers.openai.com/api/docs/guides/realtime-vad
- Lesson: speech-to-speech can support low-latency turn-taking, tool use and barge-in. Chained pipelines offer more control. SIDON keeps business logic and permissions in its backend.

## Local-first candidate assessment (research snapshot: 2026-12-07)

No provider is selected yet. The first implementation is local-only. Hosted speech inference is out of scope; no paid model, subscription or metered inference fallback is permitted.

| Capability | Candidate | Evidence and constraints | Decision |
|---|---|---|---|
| Speech-to-text | [whisper.cpp](https://github.com/ggml-org/whisper.cpp) | MIT-licensed C/C++ implementation; supports CPU-only inference, quantization and VAD. Its published memory table lists approximately 388 MB for base and 852 MB for small; medium is approximately 2.1 GB. | First STT benchmark candidate. Compare base/base.en and small/small.en with real founder recordings before selecting. |
| Text-to-speech | [Kokoro 82M ONNX](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) | The model card declares Apache-2.0 and documents JavaScript/ONNX use, including quantized runtime options. Runtime packaging, first-audio latency, pronunciation and voice quality still need testing. | First TTS benchmark candidate. Evaluate q8 and q4 variants and inspect all runtime dependencies/notices before packaging. |
| TTS alternative | [Piper (OHF-Voice)](https://github.com/OHF-Voice/piper1-gpl) | The current engine is GPL-3.0-or-later. Voice weights have separate licenses; the upstream licensing guide says the full training chain matters, and some commonly used voices inherit non-commercial dataset restrictions. | Do not bundle as the default until the exact voice's full model-card chain and distribution obligations are audited. |

### Hardware-aware benchmark plan

The founder's Linux desktop has 12 GB RAM and 20 GB swap. Swap is not a substitute for RAM in an interactive audio path. Start with Whisper base/base.en and Kokoro 82M quantized; compare Whisper small only if base accuracy is insufficient. Avoid loading STT and TTS models concurrently until peak resident memory and thermal behavior are measured.

Benchmark with consented, locally stored sample recordings and a repeatable test set:
- Ghanaian English pronunciation, names, numbers, technical vocabulary and natural speaking pace.
- Recognition accuracy for short commands and longer conversational turns; include realistic room noise and headset microphones.
- End-of-utterance-to-final-transcript latency, TTS time-to-first-audio, total generation time and interruption response.
- Peak resident memory, CPU utilization, model load time, disk footprint and sustained-session stability.
- Voice naturalness, pronunciation, intelligibility and the exact voice/model license chain.

Do not upload recordings to a hosted service during the local benchmark. Do not retain raw audio by default. No speech model has been downloaded, installed or benchmarked as part of this research snapshot.

### First implementation boundary

1. Add provider-neutral STT/TTS contracts and runtime health/capability reporting; do not hardwire a model into conversation UI.
2. Add explicit push-to-talk capture in the desktop client with clear permission, recording, stop and cancel states. No wake word or background capture.
3. Transcribe locally and submit the resulting text through the existing authenticated conversation-message path so voice and text share the same conversation ID and policy boundary.
4. Synthesize assistant replies locally, with stop/interruption support and text always available as the canonical transcript.
5. Connect the particle presence to actual capture, transcription, generation and playback lifecycle events. Never infer microphone activity from a UI toggle.
6. Keep NVIDIA BNR optional and explicit; the existing backend integration is not yet invoked by voice capture.

## Free-model-only constraint

SIDON does not use paid model APIs, subscriptions or usage-metered inference. Local downloadable models are preferred. A hosted endpoint is eligible only if its exact access terms are explicitly free and do not require a paid plan or billing commitment; any free-tier quota exhaustion fails closed. The first voice implementation is local-only. See [ADR 0021](../decisions/0021-free-model-and-local-voice-policy.md).

## Research conclusion

Do not select one voice provider yet. Benchmark realtime speech-to-speech, chained STT/agent/TTS and local speech pipelines. Measure first-audio latency, command accuracy, task completion, interruption recovery, cost, privacy, network resilience, language/accent performance and integration with shared policy.

## Acceptance criteria for first voice release

- User can start and end a voice session from mobile and desktop.
- SIDON can answer from shared venture/task context.
- User can interrupt SIDON naturally.
- A spoken request creates a durable task visible on every client.
- A spoken request cannot bypass tool permissions or approval requirements.
- User can inspect the transcript and correct a misheard command before execution when uncertainty is material.
- Audio and transcript retention are configurable and disclosed.
