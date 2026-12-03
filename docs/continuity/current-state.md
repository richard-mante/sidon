# SIDON Current Project State

> Live handoff snapshot. Verify GitHub state before relying on branch, PR and commit details.

**Last updated:** 2026-12-03  
**Project phase:** Product definition and technical architecture; Phase 0 implementation not started.

## Product direction

SIDON is a founder-first, private, software-first AI agent operations platform. It coordinates AI agents, workflows, tools and software systems. It manages agents, not people. It initially focuses on software product discovery, validation, building, deployment, maintenance and technical operations. It does not initially run physical businesses or replace human professionals.

The first installation is for the founder and supports a portfolio of independent software ventures. A configurable SaaS for other organizations is a later possibility after the founder has used SIDON in real operations and the product meets explicit readiness standards.

## Accepted foundational direction

- Portfolio scope: multiple independent software ventures.
- Controlled autonomy: agents work within explicit scopes; consequential actions require human approval.
- Hybrid deployment: local-first capabilities with optional cloud services.
- Linux-first desktop application.
- Android companion is planned; it connects to the same persistent organization/runtime.
- Voice starts with push-to-talk; wake-word is deferred until privacy and reliability are demonstrated.
- AI agents and software systems are managed; human employees are not.
- Continuous learning and self-improvement must be evidence-led, versioned, isolated, benchmarked and reversible.

See the [ADR register](../decisions/README.md) and individual ADRs.

## Technical state

No application code or workspace implementation has been established yet. The current work is architecture and implementation planning.

The first vertical proof is specified in [Phase 0 desktop/runtime spike](../../planning/implementation/phase-0-desktop-runtime-spike.md). It should validate:
1. Linux desktop shell and independently supervised local runtime.
2. Authenticated local IPC with narrow typed commands.
3. SQLite persistence and migration strategy.
4. Task creation, retrieval and durable state.
5. Graceful shutdown, crash recovery and reconnect behavior.
6. Tests for authorization boundaries and duplicate side effects.

Candidate spike stack only: Tauri 2, React/TypeScript, Rust host, separate TypeScript runtime (Node LTS; compare Bun if useful), SQLite and authenticated Unix domain socket. No final technology stack has been accepted. See ADR 0007 and the technical evaluation plan.

## Current repository / review state

- Repository: richard-mante/sidon
- Default branch: main
- Main baseline before PR #2: `39afd3fc471820b735acf3dbf04b020959ed72bf` (PR #1 documentation baseline).
- PR #2: [docs: define technical foundation evaluation plan](https://github.com/richard-mante/sidon/pull/2)
- PR branch: `architecture/technical-foundation-audit`
- PR #2 head at the start of review: `cef16b75352d5cb273580626a4ce36b7338f4828`; the AI handoff file was subsequently refreshed on the same branch.
- Review completed: documentation scope, product constraints, runtime trust boundaries, candidate-vs-accepted technology status, Phase 0 scope and continuity handoff were inspected.
- GitHub reported the PR as open and mergeable. No submitted reviews, inline review threads or commit status checks were present at review time.
- The PR contains documentation only; no application code was added and no local Linux build or tests were run.

## Work completed

- Established product identity, founder-first/software-first scope and explicit no-people-management boundary.
- Documented multi-venture portfolio model and isolation.
- Documented controlled autonomy, governance, financial intelligence, learning and Evolution Engine direction.
- Documented future SaaS transition and measurable readiness standard.
- Established architecture evaluation plan and kept stack choice open.
- Defined desktop UI/native host/local runtime trust boundaries and Linux IPC candidate.
- Specified Phase 0 implementation proof and acceptance tests.
- Added mandatory AI handoff entry point, continuity protocol, current-state snapshot and dated session log.
- Reviewed PR #2 and refreshed its AI handoff entry point to remove stale next-step instructions.

## Not yet done

- No local checkout path or terminal status has been supplied in this working thread.
- No Phase 0 app code has been created.
- No local Linux build, runtime test or benchmark has been run.
- No technology candidate has been promoted to the final stack.
- First pilot venture and detailed first end-to-end software workflow remain undecided.
- Concrete budget limits, approval thresholds and performance acceptance targets remain to be defined.

## Immediate next actions

1. Merge the reviewed documentation PR #2.
2. Get the repository cloned on the founder's Linux machine and capture `pwd`, `git status --short --branch` and the current branch.
3. Start Phase 0 implementation on a focused branch.
4. Run and document the proof on the actual Linux target; do not report tests as passing before they run.

## Session handoff rule

At the end of the next session, replace stale repository/PR/commit facts above with verified live values, record completed work and test results, add a dated session log, and state one exact next action.
