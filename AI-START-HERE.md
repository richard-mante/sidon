# SIDON — AI Start Here

> Mandatory entry point for any AI assistant, agent or contributor joining SIDON. Read this before proposing changes or continuing work.

## Read in this order

1. [README.md](README.md) — product identity, scope and principles.
2. [Current project state](docs/continuity/current-state.md) — what is true now, what is in progress and the next action.
3. [Continuity protocol](docs/continuity/README.md) — how to preserve context across sessions.
4. [Decision register](docs/decisions/README.md) — accepted, open and superseded decisions.
5. [Product vision](docs/vision/vision.md) and relevant product/architecture documents.
6. [Roadmap](ROADMAP.md) and [implementation plan](planning/implementation/README.md).
7. The latest [session log](docs/continuity/session-log/) — recent discussions and outcomes.
8. Relevant pull requests, issues, commits and source files before changing anything.

Do not rely on chat history, model memory or this file alone. Verify the current repository and GitHub state.

## Product identity — non-negotiable context

SIDON is a founder-first, private AI agent operations platform and technical backbone for software ventures and, eventually, technical systems of organizations across industries.

- Initial scope is software-first: research, opportunity discovery, validation, product strategy, design, engineering, QA, deployment, maintenance, technical operations and controlled improvement.
- It manages AI agents, workflows, tools and software systems. It does **not** manage people.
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

Check ADRs for full rationale. Do not silently promote a candidate technology to an accepted decision.

## Current technical direction

The repository is in documentation and architecture planning; it does not yet contain the Phase 0 application implementation.

The first proof is a Linux desktop shell connected to an independently supervised local runtime. It should prove lifecycle management, authenticated local IPC, persistence, task state, graceful shutdown, crash recovery and reconnection before adding agent/model complexity.

Current candidate spike, **not a final stack decision**:
- Tauri 2 desktop shell
- React + TypeScript UI
- Rust native host
- Independently executable TypeScript runtime (Node LTS; compare Bun only if useful)
- SQLite persistence
- Authenticated Unix domain socket IPC

The UI is an untrusted presentation client. The native host supervises the runtime. The runtime owns durable domain state, workflows, policy and traces. Never expose arbitrary shell, unrestricted filesystem, secret retrieval or generic tool execution to the renderer.

## How to continue work

Before implementation:
1. Inspect current branch, working tree, open PRs and recent commits.
2. Read the relevant ADRs, specs, open questions and current-state document.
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
- Label statements as **accepted**, **proposed**, **open**, **rejected** or **superseded** where ambiguity is possible.
- Preserve explicit user constraints, especially no people management, software-first scope, controlled autonomy and venture isolation.
- Ask one focused question when a decision genuinely requires the founder; do not repeatedly ask for information already documented.
- Do not claim a PR is merged unless GitHub confirms it.
- Do not claim local Linux tests passed unless they were actually run on a suitable machine.
- If a conversation introduces a new requirement, record it before moving on to unrelated implementation.

## Immediate next action

After the documentation foundation PR is merged, obtain the local repository checkout path and terminal status from the founder's Linux machine. Then begin the [Phase 0 desktop/runtime spike](planning/implementation/phase-0-desktop-runtime-spike.md) on a focused implementation branch. Verify the live repository state before acting; no Phase 0 application code or Linux tests exist yet.
