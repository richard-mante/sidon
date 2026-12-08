# SIDON JARVIS Experience: Presence, Voice, Computer Operation and Awareness

**Status:** Founder-confirmed product direction, 2026-12-08  
**Scope:** Linux desktop-first; shared conversation and operating runtime; future Android companion  
**Related:** [Organization Operating Model](organization-operating-model.md), [Voice Experience](../voice/voice-experience.md), [ADR 0021](../decisions/0021-free-model-and-local-voice-policy.md)

## Product definition

SIDON is a JARVIS-like AI operating environment. The founder should be able to speak or type naturally, see SIDON's living presence respond, give it commands, and observe it carry out authorized work across the desktop, projects, departments, ventures and agents.

The central interface is not a chatbot surrounded by decorative particles. It is a persistent, responsive AI presence connected to the real voice, conversation, computer-operation, system-awareness and agent runtimes. The organization model remains underneath this experience: SIDON Central coordinates departments and agents, while the founder interacts through one coherent interface.

**Presence must reflect real runtime events.** SIDON must never animate a listening, speaking, executing, approving or completed state unless the corresponding subsystem reports that state.

## Core experience

1. **Living presence:** a large, immersive, volumetric GPU particle formation. It breathes while idle, responds when the user speaks, changes energy and morphology during reasoning or execution, and synchronizes with actual speech output. Motion respects reduced-motion and performance settings.
2. **Voice and text parity:** voice and typing share the same conversation IDs, venture scope, context, history and action policy. Voice is not a separate assistant or a privileged authorization channel.
3. **Command execution:** SIDON interprets requests, resolves targets, plans actions, invokes authorized capabilities, reports progress and returns evidence. Commands can operate SIDON itself, navigate its workspaces, inspect approved project files, and—when explicitly granted—navigate and interact with supported desktop applications.
4. **Operational awareness:** the founder can ask what SIDON, its agents, departments and ventures are doing. The interface reflects actual operations, approvals, blockers and system health rather than static dashboard cards.
5. **Exploration without losing the conversation:** Portfolio, venture, department, agent, project, Knowledge Universe and Operations Universe are contextual destinations within one persistent SIDON experience.

## Presence Engine

The central presence is a volumetric, morphing particle system—not a static circle, face, waveform or conventional orb. It should expand, contract, flow and change density in response to meaningful runtime signals.

Canonical states:
- `idle`: ready and breathing; microphone is not active.
- `listening`: microphone capture is active following explicit user action.
- `transcribing`: local speech recognition is processing captured audio.
- `thinking`: conversation inference is in progress.
- `speaking`: SIDON is actively playing generated speech.
- `executing`: an authorized computer or agent operation is running.
- `awaiting_approval`: a specific action is blocked pending founder authorization.
- `interrupted`: playback or execution was interrupted; the interruption source is explicit.
- `error`: a subsystem reported a real error.
- `unavailable`: a required model, device or renderer is unavailable.

State changes come from typed events emitted by the relevant runtime. Audio-reactive speech motion may use local amplitude and spectral features; it must not infer or invent runtime states. The renderer must expose performance telemetry and degrade gracefully when WebGL/GPU capability is unavailable.

## Voice Engine

- Explicit push-to-talk is the first interaction; wake word, always-on microphone and background capture remain disabled unless the founder later approves a separate design.
- Capture local audio, stream or chunk it to a replaceable local STT provider, and submit the transcript to the existing authenticated conversation path.
- Generate speech with a replaceable local TTS provider and stream playback where the provider supports it.
- Support barge-in: the founder can interrupt speech, stop playback, and issue a new instruction without losing conversation context.
- Keep transcript, audio and playback lifecycle explicit. Do not retain raw audio by default.
- Voice provider/model/runtime licenses and hardware/latency/memory benchmarks must be reviewed before downloading or packaging models.
- Preserve ADR 0021: free local speech only for the first implementation; no paid APIs, hidden cloud fallback or hosted audio processing.

## Computer Operation and Navigation

Computer operation is a first-class capability, not merely route changes inside SIDON. It consists of several separately permissioned surfaces:

### A. SIDON-native navigation

- Navigate to Portfolio, ventures, departments, agents, projects, conversations, Knowledge Universe, Operations Universe, Model Hub and settings.
- Open relevant records, switch only to authorized venture scopes, focus search, and return to the conversation.
- Resolve ambiguous names by asking one concise question. Report the destination actually opened.
- This path should use typed application navigation intents and the router—not coordinate-based clicks or arbitrary JavaScript.

### B. Bounded project and file operations

- Read, search, summarize and inspect files only within a founder-granted repository/folder scope.
- Create or edit files only after the operation's write scope and exact target are authorized.
- Show the selected repository, path scope and intended changes. Preserve diffs, provenance and audit records.
- Do not infer that access to one venture grants access to another.

### C. External desktop application control

- Navigate supported applications and graphical interfaces using a dedicated computer-use adapter, with visible action traces and an immediate stop control.
- Use semantic accessibility/UI automation APIs where available; coordinate-based interaction is a documented fallback, not the default.
- Browser navigation, app switching, form filling, file selection and other interactions must remain inside explicit app/site/path scopes.
- Do not silently read private messages, credentials, browser profiles, unrelated files, clipboard contents, screen contents or other personal data.
- Screen capture, clipboard access, downloads, uploads, external communications, purchases, deletion, publishing, credential changes and system settings require separate capability grants and risk-appropriate confirmation.
- The model proposes typed actions; a trusted policy/tool broker validates identity, scope, target, risk, budget and approval before an adapter performs them. Never expose an unrestricted shell or generic command executor to the model.

### D. Operating-system actions

- OS-level navigation and read-only system queries are separate from arbitrary shell execution.
- Commands that modify files, install software, change settings, run scripts, access privileged resources or communicate externally require explicit policy grants and, where consequential, founder approval.
- Every operation has a stop/cancel path, bounded timeout, audit event and truthful result. A model response is not proof that an action occurred.

## System Awareness

Provide bounded, read-only telemetry from supported Linux interfaces:
- CPU utilization, core count, load and frequency when available.
- RAM totals, available memory and pressure.
- GPU utilization, memory and temperature only where the hardware/driver exposes them.
- Disk capacity and usage for approved volumes.
- Network connectivity and aggregate throughput; no packet/content inspection.
- Battery/power state and health when present.
- SIDON runtime, inference latency/tokens per second where available, active agents, task states and resource attribution.

Each metric includes source, sample time, units, availability and error status. Missing sensors are unavailable—not estimated or fabricated. Sampling must be bounded and low overhead. Telemetry may inform local model and agent scheduling, for example deferring another local model under memory pressure, but scheduling decisions remain observable and policy-bound. System awareness is not unrestricted surveillance.

## Unified runtime and event model

The following subsystems are separate but connected through typed, authenticated, observable events:

- Presence Engine — GPU particle rendering and real state presentation.
- Voice Engine — capture, local STT/TTS, playback and interruption.
- Conversation Runtime — shared context, streaming, history and intent resolution.
- Computer Operation — typed navigation, scoped adapters, action policy and audit.
- System Awareness — Linux telemetry and resource-aware scheduling.
- Agent Runtime — durable assignments, runs, tools, evidence, approvals and cancellation.
- Experience Layer — one coherent interface, contextual navigation and operation visibility.

The renderer is an untrusted client. It cannot grant itself tools or permissions. Runtime policy remains authoritative. A request from voice, text, keyboard or UI must reach the same policy boundary.

## Command lifecycle

1. Capture the user request and identify whether it is a question, navigation intent, read operation, write operation or external side effect.
2. Resolve conversation, active venture, target application/record and scope. Ask only for essential ambiguity.
3. Produce a typed action plan with exact targets, steps, risk and expected outcome.
4. Check actor identity, capability grant, path/app/site scope, policy version, budget and approval requirements.
5. Present a concise confirmation for consequential or ambiguous actions; approvals bind the exact action and target.
6. Execute through a narrow adapter with timeouts, cancellation and audit events.
7. Verify the resulting state independently where possible; attach evidence and report partial failures honestly.
8. Return focus to the persistent SIDON conversation without losing context.

## Delivery order

1. Reconcile actual voice, runtime IPC, Tauri and presence code; define the canonical presence event/state contract.
2. Implement typed in-app navigation commands and connect them to real router destinations.
3. Implement push-to-talk local capture → STT → shared conversation, then local TTS → playback → interruption.
4. Connect the particle renderer to real presence events and speech audio features.
5. Add read-only Linux system awareness and resource-aware model scheduling.
6. Implement governed computer-use adapters for a narrow, explicitly supported set of applications; begin with browser/app navigation and accessibility APIs.
7. Connect commands to durable agent assignments/runs and Operations Universe.
8. Expand application coverage only after permissions, auditing, cancellation and recovery are tested.

## Acceptance criteria

- Voice and text continue the same scoped conversation and produce the same policy decisions.
- Push-to-talk visibly indicates capture only while the microphone is active; no hidden capture occurs.
- User can interrupt speech and stop an active operation.
- Navigation commands reach real registered routes and report the actual destination.
- Computer-use actions are scoped, visible, cancellable, auditable and denied by default without capability grants.
- Destructive/external actions require explicit approval bound to the exact action.
- System metrics report real source-backed values or unavailable states; no fabricated telemetry.
- Presence state and speech animation are driven by real runtime events/audio.
- No paid inference/audio service or silent cloud fallback is introduced.
- Unit, integration and end-to-end tests cover allowed, denied, ambiguous, interrupted, cancelled and failed actions.
- No local build, hardware metric, visual or end-to-end capability is called verified until it has been run on a supported environment.

## Current implementation boundary

As of main `c782f7f`, SIDON has an initial deterministic, allowlisted text-command resolver that remains available without an inference model or hosted-provider consent for explicit single-target navigation to registered SIDON routes, alongside a WebGL particle formation with only ready/thinking/unavailable states, a text conversation workspace, local voice-provider contracts/registry and NVIDIA background-noise-removal support. The voice contracts do not yet mean microphone capture, STT, TTS playback or barge-in is connected. The native navigation resolver is not a general command planner and cannot operate external applications. No computer-use adapter, Linux telemetry service or complete agent execution runtime is implemented. This document defines the accepted target, not shipped capability.
