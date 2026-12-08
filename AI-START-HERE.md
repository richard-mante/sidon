# SIDON — AI Start Here

> Mandatory entry point for any AI assistant, agent or contributor joining SIDON.

## Read before acting

1. README.md — product identity and principles.
2. docs/continuity/current-state.md — latest implementation state, limitations, verification evidence and next sequence.
3. docs/continuity/README.md — continuity protocol.
4. docs/decisions/README.md — accepted, open and superseded decisions.
5. docs/product/experience-architecture.md and ADR 0017 — founder experience; docs/architecture/sidon-core-context.md — trusted identity and model context; docs/architecture/model-hub.md and ADR 0018 — providers and inference.
6. docs/operating-framework/README.md, docs/agent-skills/README.md, docs/procedures/README.md, and the relevant security/governance specifications.
7. ROADMAP.md, planning/implementation/README.md, planning/implementation/PROJECT-BLUEPRINT.md, and the latest dated session log.
8. Relevant source, migrations, tests, open/merged PRs, commits and CI runs before changing anything.

The repository is the canonical project record. Verify current GitHub state; do not rely on chat history or this file alone.

## Product identity — non-negotiable

SIDON is a founder-first, private, AI-powered operating environment for a portfolio of software ventures. It is immersive, graph-driven and conversational—not a conventional dashboard/CRUD application with AI features attached.

- The founder opens into SIDON Portfolio, enters a venture's coherent environment, explores intelligence, Operations Universe and Knowledge Universe, and communicates naturally with SIDON Central, departments and agents.
- Conversation is the default interaction. Ask concise clarifying questions and reveal contextual typed inputs only when needed; reserve full forms for genuinely structured work.
- Software-first: research, discovery, validation, product strategy, design, engineering, QA, deployment, maintenance and technical operations.
- SIDON manages AI agents, workflows, tools and software systems. It does not manage human employees.
- One installation supports multiple independent ventures. Venture data, memory, credentials, budgets and records are isolated by default.
- Founder-first private product now; SaaS is conditional on real-world proof and readiness.
- Consequential actions, sensitive access and governance changes require appropriate human authorization.
- Learning and self-improvement are evidence-led, versioned, evaluated, reviewed, reversible and never silently allowed to rewrite trusted policy.
- Any future personal-assistant context must remain isolated from company data and credentials.

## Accepted experience and architecture

| Area | Direction | Status |
|---|---|---|
| Portfolio and venture experience | Immersive, graph-driven environments | Accepted — ADR 0017 |
| Interaction | Conversation first; contextual inputs; forms as supporting tools | Accepted — ADR 0017 |
| Visual direction | Dark-first, premium, purposeful motion and accessible | Accepted direction |
| Autonomy | Explicit scopes, permissions, budgets and human approvals | Accepted |
| Deployment | Hybrid, local-first with optional cloud | Accepted |
| Desktop | Linux first | Accepted direction |
| Mobile | Android companion to the same runtime | Accepted direction |
| Voice | Push-to-talk first; wake word deferred | Accepted direction |
| Workforce | AI agents and software systems, not people | Accepted |
| Commercial model | Founder-first; SaaS after proof | Accepted |
| Final technology stack | Evidence-based evaluation | Open |

## Current implementation reality

Read docs/continuity/current-state.md for exact PRs, commit, open PRs, readiness counts and verification evidence. The short version:

- Portfolio, first Venture Environment, conversational venture setup and operation history are implemented.
- Persistent venture-scoped conversations and non-streaming inference are connected to local Ollama and consent-gated NVIDIA hosted chat.
- NVIDIA's 37-entry catalogue is present. The current snapshot has 7 integrated chat models, 14 integrated specialist models, 8 verified-but-not-integrated specialist APIs, 4 awaiting endpoint verification and 4 catalogue-only entries.
- Specialist adapters include embeddings, reranking, document parsing, image question-answering, advisory content safety, structured prediction, PII detection and Ising Calibration vision analysis. They are not yet a complete Knowledge Universe workflow.
- Chat inference does not equal agent execution. There is no complete secure tool broker, bounded agent execution system, durable workflow orchestrator, department routing or autonomous venture operation.
- Knowledge and Operations graph experiences must be backed by canonical records and real events; never fabricate nodes, relationships or activity.
- Streaming, cancellation, model downloads, usage accounting, multimodal conversation attachments and additional provider adapters remain incomplete.
- The latest inspected GitHub Actions run is reported failed; local founder-machine verification is not confirmed. Never claim checks passed unless actually run.

## Trust and governance invariants

- The renderer is an untrusted presentation client; it never receives arbitrary shell, filesystem, secret or generic tool execution access.
- Runtime authorization is authoritative; UI visibility, agent role, skill assignment and tool availability do not grant permission.
- Skills, knowledge, procedures, tools, permissions and experience are distinct.
- Every meaningful operation has scope, objective, risk, approved procedure, acceptance criteria and an auditable outcome.
- Cross-venture access is denied by default.
- Approvals bind the exact action, scope, operation, policy version and payload digest.
- Agents cannot self-grant authority, self-approve consequential work or publish unreviewed production skills/procedures.
- Completion requires risk-appropriate evidence; failures and partial outcomes remain visible.
- Never enable agent side effects until trusted identity, policy, budget, emergency-stop, tool-broker and audit paths are integrated and tested.
- Cloud inference requires explicit consent and a policy-permitted data route. No silent local-to-cloud or free-to-paid fallback.

## How to continue

1. Inspect latest main, open PRs, recent commits and CI.
2. Read relevant ADRs/specs and source before editing.
3. Keep work focused on a branch and PR.
4. Run checks in a real supported environment where possible; distinguish executed checks from authored tests.
5. Update specifications, tests, changelog, current-state and session log with every meaningful change.
6. Review actual diffs and trust boundaries; merge only when acceptance gates pass. A merged PR does not imply a green build.

## Immediate engineering priority

Follow planning/implementation/PROJECT-BLUEPRINT.md and the current-state sequence. First establish a verified baseline on the founder's Zorin machine and reconcile the current open PRs. Then complete the missing governance/control-plane gates and durable workflow foundation. Build Knowledge Universe as a real provenance-aware ingestion/retrieval vertical slice using the specialist adapters already integrated. Only after the required controls and durable orchestration are complete should SIDON execute bounded agent tasks through a secure tool broker.

Do not start unrestricted model-driven tool execution ahead of these controls.

## Accuracy rules

- Never invent implementation, approvals, repository state or test results.
- Treat source, tests, ADRs and current-state evidence as canonical.
- Label accepted decisions, proposals and open questions accurately.
- Preserve no-people-management, software-first, controlled-autonomy and venture-isolation requirements.
- Ask only when a founder decision is genuinely required.
- Do not claim tests/builds passed unless they actually ran successfully.
