# 2026-12-07 — Founder experience and conversational product reset

## Context

The founder clarified the intended SIDON product experience after reviewing the earlier assessment. SIDON is intended to open into an immersive portfolio of ventures. Selecting a venture enters its own environment, where the founder can inspect intelligence and analytics, see departments and agents at work, explore Knowledge Universe and Operations Universe, and communicate with SIDON Central, departments and individual agents.

The founder confirmed that the portfolio and venture environments should be primarily immersive and graph-driven, with conventional lists, tables, settings and forms available as supporting tools.

The founder also confirmed a premium, futuristic visual direction and a conversation-first interaction model: users express intent in natural language; SIDON asks concise clarifying questions and presents contextual input fields only when structured data is needed. Full forms remain appropriate for dense configuration, bulk editing and tasks where they are genuinely clearer.

## Decisions recorded

- ADR 0017 accepted: immersive, graph-driven and conversational founder experience.
- SIDON Portfolio is the entry environment.
- Selecting a venture opens a coherent Venture Environment.
- Department and Agent Spaces expose capabilities, current work, outputs, evidence and conversations.
- Knowledge Universe represents what SIDON knows; Operations Universe represents what SIDON is doing. They are connected through stable references but remain separate canonical domains.
- Conversation is an interaction surface, not an authorization boundary. Requests become scoped, durable operations and use existing policy, budget, approval, emergency-stop and audit controls.
- Dark-first, premium, futuristic design with purposeful motion, accessibility and truthful visualized state.
- Founder-first private use remains the priority; future SaaS is conditional.

## Documentation updated on this branch

- Added docs/product/experience-architecture.md.
- Added docs/decisions/0017-founder-experience-and-conversational-interaction.md.
- Updated VISION.md and docs/vision/vision.md.
- Updated docs/product/product-strategy.md.
- Updated docs/architecture/overview.md and docs/architecture/multi-venture-portfolio.md.
- Updated docs/agent-system/agent-workforce.md.
- Connected Knowledge Universe and Operations Universe specifications to the unified venture experience.
- Updated docs/decisions/README.md.
- Reordered planning/implementation/PROJECT-BLUEPRINT.md around the founder experience and conversational workflow.
- Replaced the conflicting ROADMAP.md phase sequence with a reference to the authoritative blueprint.
- Updated README.md, AI-START-HERE.md and this continuity snapshot.

## Merge status

- PR #61: https://github.com/richard-mante/sidon/pull/61
- Squash-merged to main as 80ec34c62e5a8049a1ead84917a2cd4b64de8ea4.
- GitHub Actions runtime and desktop jobs failed before any steps were allocated; this is an infrastructure/runner failure, not a demonstrated source failure.

## Implementation status

Documentation changes only. No application source code was changed. No local tests, typecheck, build or native app visual verification were run for this documentation change.

## Next steps

1. Verify the current main baseline on the founder's Zorin OS without discarding local changes.
2. Inspect the current desktop route/shell and runtime contracts before redesigning the primary experience.
3. Implement the first vertical slice connecting the immersive portfolio/venture shell to real records and conversational operation intake.


## Jarvis redesign decisions — confirmed

The founder selected:
- **Visual personality:** immersive.
- **Navigation:** minimal.
- **Primary interaction:** equal voice and text.

## First implementation slice on this branch

- Replaced the decorative orb/orbit placeholder with a canvas-rendered particle formation. The particle field has distinct calm, thinking and unavailable treatments and respects reduced-motion preferences.
- Replaced the full-width grouped venture sidebar with an accessible icon-only navigation rail. Route labels remain available to assistive technology and hover titles.
- Kept the conversation history and provider selection contextual to the conversation workspace; the rail is the global navigation surface.
- Voice controls are intentionally not shown yet: microphone capture and speech processing must be real, permissioned and interruptible before a microphone control is exposed.

## Validation boundary

The GitHub connector can commit source changes but cannot run the founder's Linux desktop, pnpm workspace checks or visual review. Those checks remain explicitly unverified until run in a real build environment.
