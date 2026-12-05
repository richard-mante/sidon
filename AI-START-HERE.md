# SIDON — AI Start Here

> Mandatory entry point for any AI assistant, agent or contributor joining SIDON. Read this before proposing changes or continuing work.

## Read in this order

1. README.md — product identity, scope and principles.
2. docs/continuity/current-state.md — what is true now, what is in progress and the next action.
3. docs/continuity/README.md — how to preserve context across sessions.
4. docs/decisions/README.md — accepted, open and superseded decisions.
5. docs/vision/vision.md and relevant product/architecture documents, including docs/architecture/operation-and-capability-contracts.md when working on domain foundations.
6. docs/operating-framework/README.md and docs/agent-skills/README.md.
7. ROADMAP.md and planning/implementation/README.md.
8. The latest dated session log.
9. Relevant pull requests, issues, commits and source files before changing anything.

Do not rely on chat history, model memory or this file alone. Verify the current repository and GitHub state.

## Product identity — non-negotiable context

SIDON is a founder-first, private AI agent operations platform and technical backbone for software ventures and, eventually, technical systems of organizations across industries.

- Initial scope is software-first: research, opportunity discovery, validation, product strategy, design, engineering, QA, deployment, maintenance, technical operations and controlled improvement.
- It manages AI agents, workflows, tools and software systems. It does not manage people.
- It does not initially operate physical businesses or replace human professionals.
- One private SIDON installation supports a portfolio of independent software ventures.
- Each venture has its own objectives, agents, memory, credentials, budgets, finances and records. Cross-venture access is denied by default.
- SIDON is being built for its founder first. A configurable SaaS for other organizations is a possible later stage, only after real-world use and measurable readiness.
- Human approval remains necessary for consequential actions, sensitive access, spending, legal/regulated matters and decisions outside an agent's authority.
- Continuous learning is proactive, but self-modification is isolated, versioned, benchmarked, reviewed, reversible and never allowed to silently rewrite trusted policy.
- Personal-assistant functionality, if ever added, must be isolated from company data and credentials.

## Foundational decisions

| Area | Current direction | Status |
|---|---|---|
| Scope | Portfolio of independent software ventures | Accepted |
| Autonomy | Controlled autonomy; agents work within explicit boundaries | Accepted |
| Deployment | Hybrid: local-first with optional cloud capabilities | Accepted |
| Desktop | Linux first | Accepted |
| Mobile | Android first, companion to the same runtime | Accepted direction |
| Voice | Push-to-talk first; wake word only after privacy/reliability proof | Accepted direction |
| Commercial model | Founder-first now; SaaS only after proof | Accepted |
| Organization | Agents and software systems, not people management | Accepted |
| Initial stack | No final stack selected; evaluate candidates with evidence | Open |

The Phase 0 code is an implementation spike, not a final stack decision.

## Current technical state

The repository now contains the Phase 0 desktop/runtime implementation merged to the default branch `main` (PRs #3–#7). Do not refer to the old implementation branch as the current project branch. It includes:
- Tauri 2 desktop shell and React/TypeScript UI.
- Rust native host that launches a separate Node runtime.
- Authenticated local Unix socket with a per-launch capability sent through an inherited private channel.
- SQLite task persistence, validation and idempotent creation.
- Runtime restart/crash diagnostics and automated runtime tests.

Read docs/implementation/phase-0-test-guide.md and docs/continuity/current-state.md before continuing. CI and local Zorin OS testing are not yet verified. Packaged sidecar distribution, installer packaging, agent execution and model integration remain out of scope.

The renderer is an untrusted presentation client. It must not receive arbitrary shell, unrestricted filesystem, secret retrieval or generic tool execution capabilities. The native host supervises the runtime; the runtime owns durable state. The current capability/socket design is a first security layer, not a complete defense against same-user compromise.

## How to continue work

Before implementation:
1. Inspect current branch, working tree, open PRs, CI and recent commits.
2. Read relevant ADRs, specs, open questions and current-state document.
3. Identify whether a request changes an accepted decision or merely explores an option.
4. If a decision changes, update the ADR, register, affected specs and current-state document together.
5. Implement in a focused branch/PR; do not silently push speculative changes to main.
6. Run tests and checks in the actual target environment where possible. Distinguish verified results from proposed tests or unverified assumptions.
7. Update documentation in the same change as implementation.

At the end of every work session, update the current-state document, add a dated session log, update the changelog for meaningful repository changes, and revise ADRs/specifications/roadmap when needed.

Record important discussion outcomes, not just code commits: accepted decisions, rejected options, rationale, unresolved questions, risks, exact branch/PR/commit, tests actually run and next concrete action.

## Accuracy rules for AI contributors

- Never invent prior decisions, implementation, tests, approvals or repository state.
- Treat this repository as the canonical project record; chat history is supplementary.
- Label statements as accepted, proposed, open, rejected or superseded where ambiguity is possible.
- Preserve explicit user constraints, especially no people management, software-first scope, controlled autonomy and venture isolation.
- Ask one focused question when a decision genuinely requires the founder; do not repeatedly ask for information already documented.
- Do not claim a PR is merged unless GitHub confirms it.
- Do not claim local Linux tests passed unless they were actually run on a suitable machine.
- If a conversation introduces a new requirement, record it before moving on to unrelated implementation.

## Immediate next action

Validate the Phase 0 implementation branch and its GitHub Actions checks, fix any failures, open a focused PR to main, and provide the founder with exact local test instructions only after the online work is complete.
