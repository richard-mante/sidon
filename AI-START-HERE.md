# SIDON — AI Start Here

> Mandatory entry point for any AI assistant, agent or contributor joining SIDON.

## Read in this order

1. `README.md` — product identity and principles.
2. `docs/continuity/current-state.md` — verified implementation state and next action.
3. `docs/continuity/README.md` — continuity protocol.
4. `docs/decisions/README.md` — accepted, open and superseded decisions.
5. Relevant vision, product, architecture and security specifications.
6. `docs/operating-framework/README.md`, `docs/agent-skills/README.md`, and `docs/procedures/README.md`.
7. `ROADMAP.md`, `planning/implementation/README.md`, and the latest session log.
8. Relevant source files, pull requests, commits and CI runs before changing anything.

The repository is the canonical project record. Verify current GitHub state; do not rely on chat history or this file alone.

## Product identity — non-negotiable

SIDON is a founder-first, private AI agent operations platform and technical backbone for software ventures and, eventually, technical systems across industries.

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
| Autonomy | Explicit scopes, budgets, permissions and human approvals | Accepted |
| Deployment | Hybrid, local-first with optional cloud | Accepted |
| Desktop | Linux first | Accepted direction |
| Mobile | Android companion to the same runtime | Accepted direction |
| Voice | Push-to-talk first; wake word deferred | Accepted direction |
| Commercial model | Founder-first; SaaS after proof | Accepted |
| Workforce | AI agents and software systems, not people | Accepted |
| Final technology stack | Evidence-based evaluation required | Open |

The Phase 0 stack is a technical proof, not a final architecture decision.

## Current technical baseline

PRs #1–#16 and #18–#21 are merged to `main`; PR #17 was closed as superseded by #18. The repository includes:
- Tauri 2 / React desktop shell and Rust native host.
- Separate Node.js/TypeScript runtime with authenticated local Unix-socket IPC.
- SQLite task persistence and runtime diagnostics.
- Zod operation, agent-capability, procedure and policy contracts.
- Pure operation, agent/skill, procedure and policy lifecycle/domain evaluators.
- SQLite operation persistence, immutable agent/skill registries, governed procedure registry, immutable permission/approval storage, versioned budget/emergency-control ledgers, and an organization/venture registry with append-only membership history.

Important boundary: operation intake, scoped listing, retrieval, event history, SOP-gated classification and restricted manual transitions are exposed through authenticated runtime commands and Tauri. The desktop UI supports operation intake, listing and cancellation. Procedure authoring/review, skills, agents, permissions and approvals are not yet exposed through founder workflows. A host-derived founder principal is created after native-host capability authentication. The organization/venture registry supports multiple workspaces, ventures, and membership-checked scopes; the initial founder membership is local and founder-owned. The registry and scope commands are now exposed through the Tauri bridge and desktop workspace/venture selector, including atomic workspace-plus-first-venture creation. This is not OS-user authentication or a multi-user account system. There is no tool broker, agent execution, model gateway, workflow orchestrator, or end-to-end operating UI yet. Budget and emergency-stop persistence are implemented but are not yet connected to a tool broker or UI.

Read `docs/continuity/current-state.md` for exact PR/commit and verification details. GitHub Actions has repeatedly failed before useful job execution; CI and founder-machine build/test status remain unverified.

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

Build the authenticated runtime control plane around the foundations already merged:
1. Add full operation, procedure, skill, agent and approval command bridges to the native host, with founder-facing screens and scope-aware audit views.
2. Connect policy decisions to atomic budget reservations and emergency-stop checks immediately before side effects; fail closed when any provider is unavailable.
3. Add an append-only audit/outbox path and tests proving scope isolation, authorization, replay safety and exact-payload approvals.
4. Build workflow orchestration: versioned definitions, dependencies, leases, checkpoints, retries, recovery and independent QA.
5. Only then add a tool broker and bounded agent execution.

Do not start model calls or unrestricted tool execution ahead of these controls.

## Accuracy rules

- Never invent implementation, approvals, repository state or test results.
- Treat repository documentation and source as canonical.
- Label accepted decisions, proposals and open questions accurately.
- Preserve the explicit no-people-management, software-first, controlled-autonomy and venture-isolation requirements.
- Ask only when a founder decision is genuinely required.
- Do not claim tests/builds passed unless they actually ran successfully.
