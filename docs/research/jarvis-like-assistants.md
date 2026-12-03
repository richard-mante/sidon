# JARVIS-Like Assistant Research

**Research baseline:** 2026-12-03  
**Purpose:** Extract architectural and product lessons from established open-source voice assistants and current voice-agent patterns. This is a design study, not a dependency selection.

## Projects worth studying

| Project / approach | What to inspect | Useful lesson for SIDON | Caution |
|---|---|---|---|
| [OpenVoiceOS](https://github.com/OpenVoiceOS/OpenVoiceOS) | Message bus, independent services, skills/plugins, device abstraction, intent pipeline | A voice platform should have stable contracts between listening, reasoning, skills, and audio output; devices can act as satellites | Do not import its full stack before proving it fits SIDON's agent runtime |
| [Leon](https://github.com/leon-ai/leon) | Personal assistant, tools, memory, skills, agent loop, desktop direction | Personal assistant should remember selectively and execute multi-step tasks through tools | Current 2.0 is a developer preview; legacy documentation may not reflect current architecture |
| [Home Assistant Assist](https://www.home-assistant.io/voice_control/) | Local voice pipeline, phone companion, wake-word devices, local/cloud choices | Make each voice stage replaceable and give users privacy/local-processing choices | Its domain is smart-home control, not a multi-venture company factory |
| Realtime voice-agent patterns | Speech-to-speech, turn detection, tool calls, interruption handling | Natural voice requires low latency, streaming, barge-in, and backend-controlled tools | Realtime audio does not replace durable workflows, identity, permissions, or audit |

## Comparative findings

### 1. Modular voice runtime
OpenVoiceOS explicitly separates microphone input, wake-word detection, speech-to-text, intent processing, skills, text-to-speech, and GUI/audio output. Its message bus and formal contracts support replaceable components and multi-device topologies.

**SIDON implication:** define a voice subsystem and stable provider contracts. Do not make voice transport the owner of business workflows. The voice interface submits typed commands to SIDON Core.

### 2. Personal assistant memory and tools
Leon is an open-source personal assistant evolving toward an agentic model with tool execution, layered memory, skills, and task loops. Its repository currently labels the 2.0 desktop direction as preview work.

**SIDON implication:** borrow the idea of selective, scoped memory and tools with explicit execution paths. Preserve venture isolation and governance as first-class constraints.

### 3. Local-first and replaceable speech stages
Home Assistant Assist supports local voice pipelines and companion-app/device interfaces. Its documented pipeline separates wake word, speech recognition, conversation agent, and speech generation.

**SIDON implication:** support local and cloud speech components behind adapters. Make local mode a deliberate privacy option, with realistic hardware and quality expectations.

### 4. Natural realtime conversation
Current realtime voice-agent guidance distinguishes speech-to-speech sessions from chained pipelines. Realtime sessions can support turn detection, tool calls, and user interruption; chained pipelines provide more control and visibility over intermediate text.

**SIDON implication:** benchmark both. Realtime is a strong candidate for the JARVIS-like conversational mode; chained processing is useful for auditable commands and local/offline fallbacks.

## Recommended SIDON product pattern

Use a **hybrid conversational architecture**:

- Realtime voice for natural open-ended conversations and spoken briefings.
- Typed SIDON commands and the shared tool broker for actual work.
- Chained transcription and confirmation for ambiguous or high-impact requests.
- Local speech components for selected privacy-sensitive or offline capabilities.
- One conversation/session model shared across desktop and mobile.
- Same task, policy, approval, and audit services regardless of input modality.

## What not to copy

- Do not build an assistant that only responds to a wake word and a fixed list of home-automation intents.
- Do not let an LLM directly execute arbitrary shell commands from a voice transcript.
- Do not make the phone a separate brain that loses state when the app closes.
- Do not assume always-on microphone access is reliable or allowed in the background on every mobile OS.
- Do not assume a spoken “yes” is sufficient authorization for every consequential action.
- Do not retain raw audio indefinitely by default.

## Benchmark plan

Build the same test suite for each candidate voice stack:
1. Ask for a concise status briefing for a selected venture.
2. Ask a follow-up that refers to a task mentioned in the briefing.
3. Interrupt the assistant mid-response and ask a different question.
4. Create a bounded research task and verify its task ID and state.
5. Deliberately mis-speak a venture or project name and measure clarification behavior.
6. Request a simulated consequential action and verify approval gating.
7. Repeat under weak network conditions and with local-only components.

Measure:
- Time to first audible response and total response latency.
- Speech recognition accuracy, including names and Ghanaian English accents.
- Correct venture/task resolution.
- Successful tool execution and policy compliance.
- Interruption and recovery quality.
- Offline degradation and reconnect behavior.
- Cost per minute/session and infrastructure overhead.
- Data handling, provider retention, and local processing options.

## Sources

- OpenVoiceOS architecture: https://openvoiceos.github.io/beta-technical-manual/architecture-overview/
- OpenVoiceOS project: https://github.com/OpenVoiceOS/OpenVoiceOS
- Leon project: https://github.com/leon-ai/leon
- Home Assistant Assist: https://www.home-assistant.io/voice_control/
- Home Assistant local voice: https://www.home-assistant.io/voice_control/voice_remote_local_assistant
- OpenAI voice agents: https://developers.openai.com/api/docs/guides/voice-agents
- OpenAI Realtime API: https://developers.openai.com/api/docs/guides/realtime
- OpenAI voice activity detection: https://developers.openai.com/api/docs/guides/realtime-vad
