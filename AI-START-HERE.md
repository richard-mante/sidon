# SIDON — AI Start Here

> Mandatory entry point for any AI assistant, agent or contributor joining SIDON.

## Read in this order

1. `README.md` — product identity and principles.
2. `docs/continuity/current-state.md` — verified implementation state and next action.
3. `docs/continuity/README.md` — continuity protocol.
4. `docs/decisions/README.md` — accepted, open and superseded decisions.
5. Read `docs/product/experience-architecture.md` and ADR 0017 first for the accepted founder experience; read [Model Hub Architecture](docs/architecture/model-hub.md) and ADR 0018 before implementing providers, conversations or agent model assignments; then read relevant vision, product, architecture and security specifications.
6. `docs/operating-framework/README.md`, `docs/agent-skills/README.md`, and `docs/procedures/README.md`.
7. `ROADMAP.md`, `planning/implementation/README.md`, and the latest session log.
8. Relevant source files, pull requests, commits and CI runs before changing anything.

The repository is the canonical project record. Verify current GitHub state; do not rely on chat history or this file alone.

## Product identity — non-negotiable

SIDON is a founder-first, private, AI-powered operating environment for a portfolio of software ventures. It is immersive, graph-driven and conversational—not a conventional dashboard/CRUD application.

- The founder opens into SIDON Portfolio, enters a venture's coherent environment, explores its intelligence, Operations Universe and Knowledge Universe, and communicates with SIDON Central, departments and agents.
- Conversation is the default interaction. Ask concise clarifying questions and show contextual typed inputs when necessary; reserve full forms for genuinely structured work.
- Software-first: research, discovery, validation, product strategy, design, engineering, QA, deployment, maintenance and technical operations.
- SIDON manages AI agents, workflows, tools and software systems. It does not manage people.
- One installation supports multiple independent software ventures. Venture data, memory, credentials, budgets and records are isolated by default.
- Founder-first private product now; SaaS is conditional on real-world proof and readiness.
- Consequential actions, sensitive access, spending and governance changes require appropriate human authorization.
- Learning and self-improvement are evidence-led, versioned, evaluated, reviewed, reversible and never silently allowed to rewrite trusted policy.
- Any future personal-assistant context must remain isolated from company data and credentials.

## Foundational direction

| Area | Direction | Status |
|---|---|---|
| Scope | Independent software venture portfolio | Accepted |
| Primary experience | Immersive, graph-driven portfolio and venture environments | Accepted — ADR 0017 |
| Interaction | Conversation first; contextual inputs when needed; forms as supporting tools | Accepted — ADR 0017 |
| Visual direction | Dark-first, premium, futuristic, purposeful motion and accessible | Accepted direction — ADR 0017 |
| Autonomy | Explicit scopes, budgets, permissions and human approvals | Accepted |
| Deployment | Hybrid, local-first with optional cloud | Accepted |
| Desktop | Linux first | Accepted direction |
| Mobile | Android companion to the same runtime | Accepted direction |
| Voice | Push-to-talk first; wake word deferred | Accepted direction |
| Commercial model | Founder-first; SaaS after proof | Accepted |
| Workforce | AI agents and software systems, not people | Accepted |
| Final technology stack | Evidence-based evaluation required | Open |

The Phase 0 stack is a technical proof, not a final architecture decision. Local development keeps the desktop and runtime native on Linux; Docker Compose is optional supporting infrastructure, not a prerequisite.

## Current technical baseline

PRs #1–#16, #18–#31, #33 and #34 are merged to `main`; PR #17 was closed as superseded by #18. The repository includes:
- Tauri 2 / React desktop shell and Rust native host.
- Separate Node.js/TypeScript runtime with authenticated local Unix-socket IPC.
- SQLite task and operation persistence, scoped workspace/venture registry, and runtime diagnostics.
- Optional Docker Compose PostgreSQL profile for explicit server-database experiments; SQLite remains active local persistence and Docker is not required for desktop development.
- Zod operation, agent-capability, procedure, policy, budget and organization contracts.
- Pure operation, agent/skill, procedure and policy lifecycle/domain evaluators.
- Immutable agent/skill registries, governed procedure registry, permission/approval storage, versioned budget/emergency-control ledgers, and append-only membership and operation history.
- Authenticated runtime/Tauri commands for operations, procedure creation, retrieval, history, review and lifecycle transition. Human identities use scrypt password authentication and session-bound native IPC; the founder can provision, suspend and reactivate venture-scoped human identities, and reset their credentials. Suspension and credential reset revoke active sessions; reactivation and password reset require a fresh sign-in. Trusted exact-payload procedure publication approval is implemented in PR #33 and requires an independent authenticated human decision.

Important boundary: the desktop supports workspace/venture selection, scoped task and operation intake, SOP drafting, independent review and separate approval sessions. The local founder remains the only workspace/venture/identity administrator; human identities receive venture-scoped access and cannot administer the portfolio. MFA, founder credential recovery, OS keychain integration, multiple simultaneous desktop sessions and fine-grained reviewer/approver grants remain outstanding. Founder-controlled suspension/reactivation, human credential reset and active-session revocation are implemented. Trusted exact-payload procedure publication approval is implemented in PR #33; the workflow requires an independent authenticated human decision. Skill/agent administration, general permission/approval workflows, budgets and emergency controls are not yet fully connected to founder screens or a tool broker. There is no tool broker, agent execution, model gateway, or durable workflow orchestrator.

Read `docs/continuity/current-state.md` for exact PR/commit and verification details. For Zorin OS setup and optional containers, read `docs/architecture/local-development-infrastructure.md` and ADR 0011. GitHub Actions has repeatedly failed before source steps execute; CI and founder-machine build/test status remain unverified.

## Trust and governance invariants

- The renderer is an untrusted presentation client; it never receives arbitrary shell, filesystem, secret or generic tool execution access.
- Runtime authorization is authoritative; UI visibility, agent role, skill assignment and tool availability do not grant permission.
- Skills, knowledge, procedures, tools, permissions and experience are distinct.
- Every meaningful operation has scope, objective, risk, a pinned approved procedure, acceptance criteria and an auditable outcome.
- Cross-venture access is denied by default.
- Approvals bind the exact action, scope, operation, policy version and payload digest.
- Agents cannot self-grant authority, self-approve consequential work, or publish unreviewed production skills/procedures.
- Completion requires risk-appropriate evidence; failures and partial outcomes remain visible.
- Never enable agent side effects until trusted identity, policy, budget, emergency-stop, tool-broker and audit paths are integrated.

## How to continue

1. Inspect `main`, open PRs, recent commits and CI.
2. Read the relevant ADRs/specs and source before editing.
3. Keep work focused on a branch and PR; do not silently push speculative changes to `main`.
4. Run checks in a real supported environment where possible. Clearly distinguish executed tests from tests merely added.
5. Update specs, tests, changelog, current-state and session log with each meaningful change.
6. Merge only after reviewing the actual diff and safety boundary. A green check is not implied by a merged PR.

## Immediate next engineering priority

Follow the experience-led delivery sequence in `planning/implementation/PROJECT-BLUEPRINT.md`. The founder experience must be built alongside trusted runtime capabilities, not postponed until the backend is complete. Begin with baseline verification and governance gaps, then deliver the Portfolio/Venture shell and conversational intake as a real vertical slice.

Complete the authenticated control plane without weakening the governance boundaries:
1. Complete remaining identity controls: MFA, founder credential recovery, device/session administration and fine-grained reviewer/approver permission grants. Human credential reset, account suspension and active-session revocation are implemented.
2. Verify the trusted exact-payload human approval workflow added in PR #33; never accept renderer-supplied approval flags or actor claims.
3. Expose skill/agent registry administration and general permission/approval workflows through narrow runtime/Tauri commands and founder-facing screens.
4. Add scope-aware append-only audit/outbox integration across operations, procedures, identities, permissions and approvals.
5. Connect policy decisions to atomic budget reservations and persistent emergency-stop checks immediately before side effects; fail closed when any provider is unavailable.
6. Build workflow orchestration: versioned definitions, dependencies, leases, checkpoints, retries, recovery and independent QA.
7. Only after these controls, add a tool broker and bounded agent execution.

Do not start model calls or unrestricted tool execution ahead of these controls.

## Accuracy rules

- Never invent implementation, approvals, repository state or test results.
- Treat repository documentation and source as canonical.
- Label accepted decisions, proposals and open questions accurately.
- Preserve the explicit no-people-management, software-first, controlled-autonomy and venture-isolation requirements.
- Ask only when a founder decision is genuinely required.
- Do not claim tests/builds passed unless they actually ran successfully.
