# 2026-12-07 — Jarvis-like SIDON experience foundation

## Founder direction

The founder confirmed that the goal is a Jarvis-like experience. SIDON must be experienced as a persistent AI operating partner, not a conventional dashboard with a chatbot attached. Conversation is the default interaction; voice is a first-class target.

## Product decisions captured

- Persistent SIDON identity and presence across portfolio and venture contexts.
- Presence states must be truthful and derived from actual runtime/client state. No simulated listening, thinking, executing or monitoring.
- Explicit push-to-talk is the first voice milestone. Wake-word activation is deferred until microphone privacy, local processing, device lifecycle and clear listening indicators are designed and tested.
- Shared context is permission-checked and scope-aware. Portfolio summaries do not grant cross-venture agent access. Personal context remains separate from venture/company data and credentials.
- Proactive awareness must derive from durable events and monitored sources, explain why it is surfaced, and distinguish observations, recommendations and actions.
- The desktop window does not own durable execution; authorized work should continue through the separately supervised runtime when that capability is implemented.

## Implementation in this branch

- Added the AssistantPresence component to the desktop conversation experience.
- Added a restrained ambient orb visual for the empty conversation state and compact thinking state.
- Presence currently reflects selected provider/model configuration and the actual in-flight inference boolean. It does not implement voice, always-on listening, background execution or agent orchestration.
- Added reduced-motion handling.
- Expanded the founder experience architecture and roadmap with the Jarvis-like interaction doctrine.
- Reconciled current-state documentation with merged PRs #95 and #96, including outstanding Base UI migration, provisional NVIDIA catalogue reference aliases and missing verification.

## Validation

- No local workspace tests, TypeScript checks, desktop build, Rust checks or visual review were run in this environment.
- The branch has not yet been validated on the founder's Zorin machine.
- Do not describe this presence component as a complete Jarvis implementation; it is an initial visual/interaction foundation.

## Next steps

1. Complete the agreed Base UI + Animate UI migration and remove Radix UI rather than mixing primitive systems.
2. Establish a shared conversation/assistant orchestration boundary outside the renderer, with scoped context assembly and provider-neutral streaming/cancellation contracts.
3. Add an explicit push-to-talk audio path with microphone permission, transcription, transcript review and spoken responses.
4. Connect assistant intent to durable operations and the governed runtime only after identity, policy, budgets, emergency stop, audit and durable workflow controls are verified.
5. Keep the founder's Zorin verification gate visible and resolve the provisional NVIDIA catalogue documentation aliases.
