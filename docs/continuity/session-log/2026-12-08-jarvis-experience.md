# 2026-12-08 — JARVIS experience and computer operation

## Founder-confirmed decisions

- SIDON must feel like a full JARVIS-style AI operating environment, not a chatbot with decorative particles.
- The living volumetric GPU particle presence is central and morphs in response to real voice, reasoning, speech and execution signals.
- Voice and text share one conversation/runtime context. Push-to-talk is the initial voice mode; wake word and always-on capture remain off.
- SIDON must accept commands and carry them out, including navigating its own workspaces and supported external desktop applications.
- Computer operation must be real, scoped, visible, cancellable, audited and governed. No unrestricted shell, generic click executor or silent access to private content.
- Read-only Linux system awareness is in scope: CPU, memory, GPU where supported, disk, network aggregate, battery where present, and SIDON inference/agent resource state.
- Telemetry should inform resource-aware model/agent scheduling, with source and availability metadata; missing sensors are never fabricated.
- One persistent conversation/presence experience connects Portfolio, ventures, departments, agents, projects, Knowledge Universe and Operations Universe.

## Source inspection

- Main inspected at `634529660955590d6b42d1e371dc7618fb199b81` (PR #121 merged).
- `assistant-presence.tsx` has a WebGL particle renderer but only `ready | thinking | unavailable` states.
- `conversation-workspace.tsx` is text-only and derives thinking from the send request; it has no voice capture or command/navigation action channel.
- `packages/contracts/src/voice.ts` defines local STT/TTS interfaces and audio metadata; `apps/runtime/src/voice-provider.ts` is a registry, not an end-to-end audio pipeline.
- `docs/voice/voice-experience.md` already describes voice goals; ADR 0021 requires local/free STT/TTS and explicit push-to-talk.
- Native desktop is Tauri 2 with a Rust host and authenticated Node runtime over a Unix socket. No computer-use or system telemetry adapter was found in the inspected source tree.
- Existing agent assignment/run Zod contracts and lifecycle evaluators are domain-only; no durable execution/tool broker is yet connected.

## Implementation sequence

1. Define the JARVIS experience and safety boundary in this document.
2. Implement native SIDON route navigation as typed intents through the existing application router.
3. Connect local push-to-talk capture, STT, shared conversation, local TTS, playback and interruption.
4. Drive presence states and audio-reactive particle behavior from actual subsystem events.
5. Add read-only Linux telemetry and resource-aware scheduling.
6. Add a narrow, governed computer-use adapter and expand only after end-to-end safety tests.
7. Connect all commands to durable agent execution and Operations Universe.

## Implemented navigation slice — PR #123

- Added an explicit phrase resolver for registered SIDON destinations, including Portfolio/Ventures, Work, Operations, Knowledge, Agents, Procedures, Approvals, Model Hub and Identity.
- Conversation composer executes only exact single-destination navigation commands directly through the router, without requiring a configured inference model or cloud consent. Unsupported/compound commands are not treated as navigation.
- Added Node built-in route resolver tests and wired them into the root test command; tests remain authored but not executed here.
- PR #123 merged as `dc3110e8f387a7476dd1d772a5748fd4fcce2514`.

## Navigation composer correction — PR #124

- Kept the composer input active when no model is available, while preserving model gating for normal assistant messages.
- Explicit route intents now change the submit affordance to Open and bypass NVIDIA consent only for the allowlisted local route transition.
- Expanded the resolver tests to cover Portfolio/Ventures.
- PR #124 merged as `c782f7f65df5490b44ccceb3d772695e519257bb`.
- GitHub Actions push run `47982932479` reported both jobs failed but exposed no steps/logs; this is not actionable evidence of a code failure. Tests remain unexecuted locally.

## Continuity update — PR #125

- Updated the current-state snapshot, product boundary and changelog to record the merged route command slice and the remaining gaps.
- PR #125 merged as `34e8c85977794ad7242f44a088a3a1f78a6388ff`.

## Verification

Documentation and source inspection only. No local tests, typecheck, build, Rust checks, hardware telemetry or visual/end-to-end tests were run. The product document explicitly distinguishes target capability from current implementation.
