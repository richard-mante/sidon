# SIDON Voice and JARVIS Experience

**Status:** Proposed capability and research direction.  
**Product goal:** A natural, responsive voice interface to the same SIDON intelligence and operating system—not a separate chatbot.

## Experience principles

- Conversational rather than command-line-like.
- Low perceived latency, streaming responses, natural pauses, and interruption support.
- Contextual: understands the current venture, task, conversation, and recent events, while confirming ambiguous targets.
- Action-capable but governed: voice can initiate work, inspect status, and prepare actions; consequential actions still require explicit approval.
- Consistent across desktop and mobile.
- User-controllable privacy: clear microphone state, explicit permissions, mute/stop controls, retention settings, and no covert recording.

## Interaction modes

1. **Push-to-talk:** reliable default for mobile and initial desktop release.
2. **In-app conversation:** user starts a voice session and speaks naturally; SIDON can be interrupted.
3. **Wake word:** optional later capability on supported devices, only when the user explicitly enables it and understands OS/background limitations.
4. **Call-style session:** full-screen audio conversation that feels like a call within the SIDON app.
5. **Optional phone-number access:** future telephony integration; not required for the initial mobile voice experience.

## Example conversations

- “SIDON, give me the morning briefing.” — spoken summary of priorities, completed work, risks, approvals, and important venture events.
- “How is the research team doing?” — current run status, blockers, and evidence gaps.
- “Ask the team to compare these two opportunities.” — creates a scoped task and confirms its venture and deliverable.
- “Pause the launch workflow.” — resolves the target workflow, checks permissions, and pauses if allowed.
- “Prepare the announcement, but don't publish it.” — creates a draft only.
- “Approve that deployment.” — SIDON reads back the exact target, environment, version, and consequences; approval requires a clear confirmation flow and any configured step-up authentication.

## Voice system architecture

Separate voice transport from SIDON's domain and workflow logic.

- **Audio client:** microphone capture, speaker playback, audio focus, device route changes, mute, and session lifecycle.
- **Voice session gateway:** authenticated session creation, ephemeral client credentials, rate limits, session policy, and provider abstraction.
- **Speech layer:** realtime speech-to-speech where appropriate; optional chained speech-to-text → SIDON workflow → text-to-speech for auditable or local processing.
- **Conversation manager:** shared conversation IDs, turn state, context retrieval, handoff to specialist agents, and interruption recovery.
- **Intent/action layer:** converts utterances into typed requests, resolves entities and venture scope, and asks clarifying questions when needed.
- **Policy and tool broker:** the same external policy enforcement used by text and desktop interactions. Models never grant themselves permissions.
- **Speech output:** configurable voice, speaking rate, verbosity, and response style; voice identity must be licensed/authorized for use.
- **Observability:** record transcript and event metadata according to user settings; never assume raw audio should be retained.

## Voice action safety

Voice input is not a privileged authorization channel.

- Low-risk actions may proceed within existing agent permissions.
- Ambiguous commands require clarification.
- Destructive or external actions require explicit confirmation.
- High-risk actions require review of a structured action summary and may require device authentication.
- Voice biometrics alone must not approve purchases, deployments, messages, credential changes, or other consequential actions.
- The spoken confirmation must be bound to the exact pending action; if the payload changes, ask again.
- A user can interrupt speech or cancel an in-progress action at any time where cancellation is still safe.

## Voice quality requirements

- Fast first response and incremental audio playback.
- Barge-in: user can interrupt SIDON; the assistant stops speaking and preserves the point of interruption.
- Turn detection tuned to avoid cutting off slower speakers or reacting to background noise.
- Echo cancellation, noise handling, Bluetooth/headset routing, and reconnect behavior.
- Transcript visibility and correction when recognition is uncertain.
- Fallback to text or push-to-talk when network, microphone, or provider is unavailable.
- Clear indication when a response is generated locally versus remotely, where applicable.

## Voice persona: SIDON

SIDON should sound composed, intelligent, warm, concise, and confident without pretending to be human. It should feel like an experienced chief of staff and technical operations partner.

- Speak naturally, not in long essays.
- Lead with the answer, then give details when asked.
- Be transparent about uncertainty and distinguish verified facts from assumptions.
- Do not claim a task is complete until the runtime confirms it.
- Use concise acknowledgements for routine actions and meaningful read-backs for consequential actions.
- Support configurable voice choices; establish a distinctive default voice through licensed TTS/voice options, not unauthorized cloning of a fictional character or actor.

## Initial technical strategy

Keep a provider-neutral voice-provider contract. Benchmark at least:
- Realtime speech-to-speech for natural dialogue and interruption.
- Chained STT + existing SIDON agent workflow + TTS for strict control, local options, and transcript inspection.
- Local speech components for offline/private commands where hardware permits.

Use short-lived session credentials minted by a trusted gateway. Never embed provider API keys in the mobile or desktop client. Voice tools call the same typed SIDON APIs and policy-aware tool broker as other interfaces.

## Research references and lessons

### OpenVoiceOS (OVOS)
- Reference: https://openvoiceos.github.io/beta-technical-manual/architecture-overview/
- Reference: https://github.com/OpenVoiceOS/OpenVoiceOS
- Lesson: voice systems benefit from small replaceable services, a message bus, plugin contracts, skills, and hardware abstraction. SIDON should borrow modularity and device separation, not copy its legacy stack wholesale.

### Leon
- Reference: https://github.com/leon-ai/leon
- Lesson: personal assistant experience can combine tools, layered memory, skills, and step-by-step task execution. Its current 2.0 work is a developer preview, so inspect the active branch and treat its direction as research, not production dependency.

### Home Assistant Assist
- Reference: https://www.home-assistant.io/voice_control/
- Reference: https://www.home-assistant.io/voice_control/voice_remote_local_assistant
- Lesson: a voice pipeline should separate wake word, speech recognition, conversation agent, and speech output. Local processing can preserve privacy and continue to be an option.

### Realtime speech agent patterns
- Reference: https://developers.openai.com/api/docs/guides/voice-agents
- Reference: https://developers.openai.com/api/docs/guides/realtime
- Reference: https://developers.openai.com/api/docs/guides/realtime-vad
- Lesson: speech-to-speech can support low-latency turn-taking, tool use, and barge-in. Chained pipelines offer more control over each stage. SIDON should keep business logic and permissions in its backend rather than trusting the voice session.

## Research conclusion

Do not select one voice provider yet. Build a small benchmark with identical tasks across:
- Realtime speech-to-speech.
- Chained STT/agent/TTS.
- Local speech pipeline.

Measure first-audio latency, command accuracy, task completion, interruption recovery, cost, privacy, network resilience, language/accent performance, and ease of integrating the shared policy system.

## Acceptance criteria for first voice release

- User can start and end a voice session from mobile and desktop.
- SIDON can answer from shared venture/task context.
- User can interrupt SIDON naturally.
- A spoken request creates a durable task visible on every client.
- A spoken request cannot bypass tool permissions or approval requirements.
- User can inspect the transcript and correct a misheard command before execution when uncertainty is material.
- Audio retention and transcript retention are configurable and disclosed.
