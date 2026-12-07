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
- Added an immersive particle formation for the empty conversation state and compact thinking state.
- Presence currently reflects selected provider/model configuration and the actual in-flight inference boolean. It does not implement voice, always-on listening, background execution or agent orchestration.
- Added reduced-motion handling.
- Replaced the wide venture navigation with a minimal icon rail and made the conversation workspace the default route.
- Removed the embedded conversation sidebar; recent threads are a compact horizontal strip and the composer remains anchored at the bottom.
- Provision the first venture-scoped central conversation when a selected venture has no prior conversation history; preserve the explicit venture selector and NVIDIA cloud consent.
- Migrated the desktop's interaction wrappers to Animate UI's Base UI-backed primitives and removed the direct `radix-ui` dependency. Scroll areas and separators use Base UI directly.
- Expanded the founder experience architecture and roadmap with the Jarvis-like interaction doctrine.
- Reconciled current-state documentation with merged PRs #95 and #96, the Base UI + Animate UI migration now committed on open PR #97 (pending verification), provisional NVIDIA catalogue reference aliases and missing verification.

## Validation

- GitHub Actions runs for the branch fail before any job steps are allocated; job logs are unavailable through the connector.
- No local frozen install, workspace tests, TypeScript checks, desktop build, Rust checks or visual review were run in this environment.
- The branch has not yet been validated on the founder's Zorin machine.
- Do not describe this presence component as a complete Jarvis implementation; it is an initial visual/interaction foundation.

## Next steps

1. Verify the Base UI + Animate UI migration and conversation-first home with a frozen install, desktop typecheck/build, Rust checks and real dialog/menu/select/sheet interaction review; resolve failures before merging.
2. Establish a shared conversation/assistant orchestration boundary outside the renderer, with scoped context assembly and provider-neutral streaming/cancellation contracts.
3. Add an explicit push-to-talk audio path with microphone permission, transcription, transcript review and spoken responses.
4. Connect assistant intent to durable operations and the governed runtime only after identity, policy, budgets, emergency stop, audit and durable workflow controls are verified.
5. Keep the founder's Zorin verification gate visible and resolve the provisional NVIDIA catalogue documentation aliases.


## Follow-up: persistent Jarvis cockpit and NVIDIA-first model choice

- The founder reported that the Jarvis interface was not visible and that Ollama continued to appear while using NVIDIA models.
- Root causes found in source: the conversation provider state initialized to Ollama regardless of saved NVIDIA credentials, and the large particle face was only rendered in empty states or during inference. Existing conversation history therefore hid the main Jarvis visual.
- Changed the conversation default to NVIDIA NIM. The Local provider remains explicitly selectable; no automatic provider fallback is introduced.
- Made the 3D particle presence a persistent cockpit stage above the scrollable conversation history, with the selected provider/model name shown in its status.
- Model Hub now opens on the NVIDIA catalogue after a configured key is detected and its copy reflects that NVIDIA chat inference is already integrated.
- The NVIDIA selector continues to include only chat-capable integrated endpoints; specialist endpoints remain task-specific.
- Validation still requires the founder's Zorin machine. No local build or visual check is claimed.


## Follow-up: conversation scrolling containment

- The conversation page had two competing scroll containers: the app-level content pane and the nested message thread. The conversation workspace also used minimum heights without a bounded available height, so the message region could push the composer/page beyond the viewport.
- Scoped the conversations route to a fixed viewport-height flex layout beneath the workspace header. The Jarvis stage and composer remain fixed; only the message thread scrolls vertically.
- Removed reliance on `scrollIntoView`, which can scroll ancestor containers as well as the message list. New messages now scroll the thread element itself, and switching/loading conversations positions that thread deliberately.
- Kept the app sidebar fixed to the screen height and its navigation independently scrollable.
- Local Tauri verification remains pending.
