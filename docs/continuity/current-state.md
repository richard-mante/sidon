# SIDON Current Project State

> Live handoff snapshot. Verify GitHub state and CI before relying on branch, PR and commit details.

**Last updated:** 2026-12-03  
**Project phase:** Phase 0 desktop/runtime implementation spike in progress.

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

See the ADR register and individual ADRs. The current code stack is a prototype candidate, not an accepted final architecture decision.

## Phase 0 implementation

Branch: implementation/phase-0-runtime-v1  
PR: https://github.com/richard-mante/sidon/pull/3 (open draft)

Implemented in code on this branch:
- Tauri 2 Linux desktop shell with React/TypeScript UI.
- Rust native host that starts and supervises a separate Node.js 24 runtime process.
- Private Unix-domain socket under an application-specific data directory.
- Per-launch 256-bit capability sent over an inherited socket pair; only the descriptor number is placed in the child environment.
- Versioned newline-delimited request/response protocol.
- SQLite task persistence, Zod validation, idempotent task creation and task listing.
- Manual runtime restart and diagnostic crash simulation.
- Runtime integration tests for authentication, malformed protocol frames, validation, idempotent retries, idempotency-key conflicts, task-list limits and database persistence after runtime restart.\n- Runtime startup cleanup closes the database and removes the socket if socket permission setup fails.
- GitHub Actions workflow for runtime tests/typechecking and Linux desktop build/Cargo check.
- Local run/test guide: docs/implementation/phase-0-test-guide.md.

The runtime is started from TypeScript source with Node and tsx. The app is currently a development build. Packaged sidecar distribution, installer/bundle generation, multi-venture administration, agents, model calls, policy engine, audit/event outbox, backups and automatic crash supervision are not implemented.

## Architecture and security caveats

- The desktop renderer only calls narrow Tauri commands; it has no generic shell, filesystem or secret API.
- Runtime socket directory is set to mode 0700; socket mode 0600; SQLite database mode 0600; runtime process umask is 0077.
- Native host creates a fresh 256-bit capability per runtime launch and passes the secret over a private inherited socket pair, not CLI arguments or environment variables.
- The capability and filesystem permissions are not a complete defense against a compromised process running as the same OS user. Linux peer-credential verification and stronger sandboxing remain follow-up work.
- Requests are serialized by a host-side mutex in this first slice.
- Runtime restart is currently manual. A process crash does not yet trigger an autonomous supervisor restart.

## Current repository state

- Repository: richard-mante/sidon
- Default branch: main
- PR #1 documentation baseline: 39afd3fc471820b735acf3dbf04b020959ed72bf
- PR #2 architecture foundation: merged as 9524295ea34df4aab91553a43f41f79184c55426
- Implementation branch: implementation/phase-0-runtime-v1
- PR #3: open draft; current head: verify the live PR #3 metadata before using a commit SHA.
- Repeated GitHub Actions runs on the branch failed before runner assignment: jobs report `runner_id: 0`, empty step lists and unavailable logs. This is not evidence of a source-code failure, but CI remains unverified. Do not treat CI as passing.
- No local Linux build or test has been run by the founder or in this session.

## Not yet done

- Determine why the initial GitHub Actions jobs failed before any steps/logs were available; verify the retry.
- Review and test the full diff for correctness and security.
- Commit a reproducible dependency lockfile after package resolution.
- Add a Rust host/runtime process integration test and improve process supervision.
- Test the app on the founder's Zorin OS machine.
- Decide whether to retain or replace candidate technologies based on actual benchmark evidence.
- Select the first pilot venture and first end-to-end agent workflow.
- Define budget caps, approval thresholds and quality targets.

## Immediate next actions

1. Inspect the retried GitHub Actions run and resolve any visible failures.
2. Review the complete PR diff; keep PR #3 in draft until checks and review are satisfactory.
3. Provide the founder with exact local setup and verification commands once online validation is complete.
4. Use test results to close Phase 0 gaps before adding agents or model integration.

## Session handoff rule

At the end of the next session, replace stale repository/PR/commit facts above with verified live values, record completed work and test results, add a dated session log, and state one exact next action.
