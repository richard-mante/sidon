# ADR 0019: Jarvis-like immersive assistant experience

- **Status:** Accepted
- **Date:** 2026-12-07
- **Decision owners:** Founder
- **Context:** SIDON's founder confirmed the defining interaction direction: an immersive visual personality, minimal navigation and equal voice/text interaction. The existing dashboard and module-first layout must not become the primary identity of the product.
- **Decision:** SIDON will present one persistent, coherent intelligence through an immersive, particle-based presence and a unified conversation surface. Voice and text are equal first-class inputs; responses may be delivered as text, audio or both. Navigation is a compact, icon-led rail that provides access to contextual workspaces without competing with the assistant. The default landing route is the conversation home with an explicit active-venture context; Portfolio remains accessible but is no longer the initial authenticated screen.
- **Relationship to ADR 0017:** This decision supersedes only ADR 0017's Portfolio-first landing arrangement. The portfolio/venture hierarchy, distinct venture environments, evidence-backed Knowledge and Operations Universes, and scope boundaries remain in force. Portfolio-wide Central access is not enabled by this UI change.
- **Interaction principles:**
  - Text remains available as a complete interaction path, including keyboard-only use.
  - Voice begins with explicit push-to-talk and clear microphone permission, listening, transcription, speaking and stop/interruption states. Wake-word activation is deferred until privacy and lifecycle controls are proven.
  - Conversation context follows the user between authorized portfolio and venture workspaces without granting cross-venture access.
  - Audio generation is a replaceable capability independent of the selected reasoning model/provider.
  - Users can interrupt speech, replay responses and change text/audio delivery without losing conversation context.
- **Visual principles:**
  - The particle formation is SIDON's core visual identity: a large, immersive, volumetric field that is the focal point of the assistant home, not a small decorative orb.
  - Render dense particle populations on the GPU with a shader-driven renderer; keep the visual engine separate from AI/provider logic and adapt quality to device capability.
  - Use particle formations, depth, soft light, and organic movement rather than connecting every particle with decorative lines.
  - Particle behavior reflects observable application/runtime states only. No fabricated listening, thinking, speaking, executing or monitoring.
  - Idle presence is calm; thinking reorganizes/converges; listening and speaking will respond to real audio activity; execution and approval states will be connected to real operation events.
  - Reduced-motion and low-performance modes are mandatory.
- **Navigation principles:**
  - Use a minimal icon-led rail with accessible labels and venture context.
  - Keep module navigation secondary; open Knowledge, Operations, Agents, Model Hub and other workspaces contextually.
  - Preserve dense configuration and structured work surfaces where they are genuinely useful; do not remove functional capabilities merely to make the UI look minimal.
- **Consequences:** The renderer is a presentation layer over the existing provider-neutral conversation/runtime contracts. Particle rendering, speech input/output, reasoning and governed execution remain separate capabilities. The UI must never expose nonfunctional microphone controls or imply capabilities that are not implemented.
- **Revisit triggers:** Founder testing shows the visual/navigation system impairs usability or the voice workflow requires a materially different interaction pattern.


## Jarvis cockpit and model selection refinement

- The Jarvis particle face is a persistent part of the conversation cockpit, not an empty-state decoration. It remains visible while a conversation has history and while the user switches threads.
- The cockpit exposes the active provider and exact selected model. When an NVIDIA credential is already configured, NVIDIA is the initial conversation provider; the founder can still switch explicitly to local Ollama.
- The conversation picker lists only NVIDIA models with a verified integrated chat operation. Specialist models remain in their dedicated workflows and are not presented as general chat choices.
- The Model Hub opens on the NVIDIA catalogue when the credential is configured and describes the actual connected inference capability accurately.
- Voice controls are not simulated. Push-to-talk and speech output will appear when their real capture, permission, and playback paths are implemented.
