# JARVIS Interface Rebuild

**Status:** Founder-approved JARVIS cockpit implementation; center-presence/right-conversation layout implemented on the main conversation route.  
**Scope:** Interface and visual system only. Existing authenticated runtime, conversation persistence, venture scope, model selection and inference paths remain in place. Voice, telemetry and agent execution backends are not part of this interface pass.

## Product intent

SIDON must feel like a present, intelligent operating environment—not a conventional chat application with a decorative animation. The founder has explicitly requested that the existing interface be replaced with a JARVIS-inspired experience designed from the ground up.

The primary surface is the JARVIS cockpit. It is the entry point for conversation and the visual home of SIDON's presence. Other areas remain accessible through the application rail and should progressively become contextual views within the same visual language.

## Experience architecture

1. **Central presence:** Large, immersive GPU particle entity. It should feel volumetric and alive, not like an avatar, face, loading spinner or small ornament.
2. **Particle morph engine:** Use the actual [mmdalipour/particle-morph](https://github.com/mmdalipour/particle-morph) engine as the sole particle implementation. SIDON vendors its MIT-licensed upstream component, shape generation, geometry hooks and GLSL shaders in `packages/particle-morph`, retaining the upstream particle engine rather than recreating it. The upstream package metadata targets React 18 / React Three Fiber 8, so SIDON adapts the integration to React 19 / React Three Fiber 9. The SIDON adapter adds controlled progress, damped state transitions and container-relative layout so the engine responds to real presence states instead of page scrolling.
3. **Voice console:** A first-class visible push-to-talk area, transcript, speaking/interrupt/stop affordances and clear microphone state. In the interface-only phase, controls must be visibly marked unavailable until real capture, STT, TTS and interruption are connected. Never simulate microphone capture or speech.
4. **Text command channel:** Keep the existing authenticated conversation flow and model selection. Text and voice are two ways into one future shared conversation runtime.
5. **Conversation transcript:** A compact, readable live transcript supporting the central presence rather than dominating the screen as a conventional chat layout.
6. **Context and navigation:** Preserve venture scope and access to Portfolio, Operations, Knowledge, Agents, Work and Model Hub. Navigation should feel like part of one operating environment, not a separate product shell.
7. **Operational awareness:** Future panels should show real agent runs, approvals, tasks, venture activity and supported system telemetry. Do not populate them with invented activity or placeholder metrics.

## Visual direction

- Dark, cinematic, technical environment with restrained cyan/ice/teal light, depth and atmospheric grid detail.
- Large central morphing particle form with a clear visual hierarchy.
- Compact application rail; quiet top context bar; command console anchored near the bottom.
- Thin technical labels and coordinates are supporting detail, not the main content.
- Strong responsive behavior for desktop and narrow screens.
- Respect reduced-motion preferences and provide a graceful renderer-unavailable state.
- Continue using Sora, Tailwind conventions, Base UI and Hugeicons. Avoid Lucide, duplicated styling, inline CSS and unnecessary dependencies.

## Interface-only boundaries

- Do not alter SQLite schemas, runtime IPC, policy, tools, agent lifecycle, voice provider contracts or inference behavior as part of this UI slice.
- Existing conversation submission, navigation command resolution, venture scope and model/provider selection must continue to work.
- Voice UI may be presented as a designed but unavailable capability. Do not claim listening, transcription, speech output or interruption works until the actual backend is integrated.
- Presence animation may morph between visual forms, but semantic states such as listening, speaking and executing must only be driven by real runtime events once those integrations exist.
- Existing non-conversation routes are not considered redesigned merely because the cockpit has changed. They must be brought into the same visual system in subsequent interface slices.

## Acceptance criteria

- The main conversation route no longer resembles a conventional chat page with a small particle header.
- The central presence is visually dominant and uses the upstream particle-morph engine's multi-stage GPU-interpolated particle target forms.
- Voice has a prominent, coherent place in the interface and honestly communicates that the engine is not connected.
- Text conversation, venture selection, model/provider selection, cloud-consent gating and explicit navigation continue to use existing backend behavior.
- Conversation history remains available without dominating the primary experience.
- Layout adapts to desktop and mobile widths without clipping the command controls or presence.
- Reduced-motion and WebGL-unavailable behavior remain graceful.
- The contributor reports actual test/build/visual verification separately from code authored or PR merged.


## Full cockpit implementation — 2026-12-08

The primary JARVIS route now uses a deliberate three-zone composition: the existing compact application rail on the left, an expansive particle presence in the center, and a persistent conversation workspace on the right. The conversation panel owns the full message history, composer, provider/model selection and session controls. It can be hidden to give the presence the full stage and reopened without losing the active session.

The center presence is the actual vendored upstream `@sidon/particle-morph` component. Its current visual states remain limited to real UI-known states (ready, thinking while inference is pending, and unavailable). The right panel presents voice as a first-class future channel but clearly reports that the voice engine is not connected; no microphone capture, speech playback, fake waveform or interruption behavior is claimed.

The desktop layout prioritizes the particle stage; narrow screens retain the presence underneath a dismissible conversation overlay. Conversation history, venture scope, local/NVIDIA provider selection, navigation intents, NVIDIA sharing preference and existing authenticated message submission remain wired to their existing application handlers.

This is the first complete primary cockpit slice, not a claim that every secondary route has already been redesigned or that voice/computer-use/system-awareness backends are implemented.


## Unified workspace chrome — 2026-12-08

All non-conversation routes now share the same JARVIS operating-environment header language: SIDON identity, current workspace context, truthful runtime availability, venture scope selection where applicable, and a direct return to the central assistant. The compact left navigation remains the persistent way to move between operational environments. This is shared application chrome; each destination still renders its existing real records and workflows rather than fabricated agent/operation data.


## Persistent conversation across workspaces — 2026-12-08

The central SIDON conversation is now available as a persistent right-side dock while the founder explores non-conversation routes. The dock uses the same root-owned conversation, venture scope, history, model/provider selection, NVIDIA consent and authenticated send handlers as the primary cockpit. It can be hidden from its own header and reopened from the shared workspace header. On narrow screens it moves below the active workspace content rather than covering it.

This keeps the assistant available while inspecting agents, tasks, operations, knowledge, ventures and model configuration. The dedicated conversation route remains the immersive full-size JARVIS cockpit.


## Persistent assistant presence across routes

The dedicated conversation route is the immersive center-presence cockpit. On all other authenticated workspaces, the same root-owned conversation is available in a persistent, hideable dock. This makes SIDON conversational while the founder explores Portfolio, tasks, agents, operations, Knowledge and Model Hub without introducing a second conversation state store. The dock preserves the selected venture, current conversation, provider/model and existing NVIDIA sharing preference.
