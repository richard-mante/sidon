# SIDON Core Identity and Conversation Context

**Status:** Runtime foundation implemented; broader organization orchestration remains in progress.

## Purpose

Every model used inside SIDON must operate with a trusted understanding of SIDON itself, the founder’s role, the organization model, the active venture and the actual capabilities available in the current build. This context is supplied by the runtime, not left to the model to infer from chat history.

## Identity

SIDON is the executive intelligence and conversational interface of a private AI-operated organization. The founder is the CEO. SIDON coordinates independent ventures and the specialized AI agents that perform bounded work across research, strategy, product, engineering, quality, marketing, finance and operations.

Departments are functional responsibilities, not human teams. Agents are software actors with explicit roles, scopes, permissions, budgets and deliverables. The founder retains authority over consequential decisions.

## Runtime-built context

Before inference, the runtime assembles a system message containing:

- SIDON’s identity, mission and organizational model.
- The founder/CEO relationship and expected interaction style.
- The active organization and venture names and stable identifiers.
- The conversation target (Central, venture, department or agent).
- Verified capabilities and explicit limitations of the current runtime.
- Venture-isolation, approval, audit and truthfulness requirements.

The provider adapters preserve this trusted system message even when older conversation history is truncated to fit context limits. The context is prepended to both local Ollama and consent-gated NVIDIA chat inference.

## Capability truth

The context describes only capabilities that exist in the repository and are connected to the current conversation path. It distinguishes persistent chat inference, operation records, agent profile/skill records and evidence-backed knowledge records from actual agent execution.

At this stage, the runtime does not provide a complete secure tool broker, executable agent harness, durable multi-agent workflow orchestration, live department routing, scheduled autonomous opportunity discovery or end-to-end repository scanning. Models must not claim otherwise.

## Security and scope

- Context is assembled only after conversation visibility and venture access checks.
- The active venture is explicit; no other venture’s private data is implied or included.
- Central conversations do not receive portfolio-wide data access merely because they are labelled Central.
- Department and agent conversation targets do not imply that a live specialist agent is executing.
- User messages and model output cannot redefine trusted identity, permissions or capability state.
- Context is not an authorization grant. Runtime policy remains authoritative for every future tool or side effect.

## Evolution

As SIDON gains verified capabilities, this context must be generated from authoritative runtime capability and policy registries rather than allowing documentation and prompts to drift. Venture-specific knowledge, current objectives, relevant decisions and operation state should be retrieved as scoped context in later slices, with provenance and bounded context budgets.