# SIDON Current Project State

> Live handoff snapshot. Verify GitHub state and CI before relying on repository details.

**Last updated:** 2026-12-03  
**Project phase:** Phase 0 foundation merged; code-level follow-up corrections merged; founder-machine verification pending.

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

- Default branch: `main`
- Implementation PR: [#3](https://github.com/richard-mante/sidon/pull/3) — **merged**
- Merge commit: `dc4dd8b17f81df1631617fdb3401f9d0ccaaed87`
- Follow-up PR: [#4](https://github.com/richard-mante/sidon/pull/4) — **merged** as `87e823958f18b10bedb82c7a4ec3ad915ecf815d`; corrected malformed-frame test delimiters and synchronized continuity documents.

Implemented:
- Tauri 2 Linux desktop shell with React/TypeScript UI.
- Rust native host that launches a separate Node.js 24 runtime process.
- Private Unix-domain socket under an application-specific data directory.
- Per-launch 256-bit capability sent over an inherited socket pair; only the descriptor number is placed in the child environment.
- Versioned newline-delimited request/response protocol.
- SQLite task persistence, Zod validation, idempotent task creation and task listing.
- Manual runtime restart and diagnostic crash simulation.
- Runtime integration tests for authentication, malformed frames, validation, idempotency conflicts, task-list limits and persistence after runtime restart.
- GitHub Actions workflow for runtime tests/typechecking and Linux desktop build/Cargo check.
- Local run/test guide: [Phase 0 test guide](../implementation/phase-0-test-guide.md).

The runtime is started from TypeScript source with Node and tsx. The app is currently a development build. Packaged sidecar distribution, installer/bundle generation, multi-venture administration, agents, model calls, policy engine, audit/event outbox, backups and automatic crash supervision are not implemented.

## Verification status

- PR #3 was merged at the founder's explicit request.
- The latest observed GitHub Actions run for its head, `47163473988`, completed with failure before runner assignment. Both jobs reported `runner_id: 0`, empty step lists and unavailable logs.
- This does not establish that the source tests failed, but it also does not verify that they pass. CI remains **unverified**.
- No local Linux build or test has been run in this session.
- The post-merge source review found two malformed-frame tests using escaped literal backslash-n sequences rather than newline frame delimiters. PR #4 corrected those test strings and was merged. The corrected tests have not been executed in a working CI runner or on the founder's machine.

## Architecture and security caveats

- The desktop renderer only calls narrow Tauri commands; it has no generic shell, filesystem or secret API.
- Runtime socket directory is set to mode 0700; socket mode 0600; SQLite database mode 0600; runtime process umask is 0077.
- Native host creates a fresh 256-bit capability per runtime launch and passes the secret over a private inherited socket pair, not CLI arguments or environment variables.
- The capability and filesystem permissions are not a complete defense against a compromised process running as the same OS user. Linux peer-credential verification and stronger sandboxing remain follow-up work.
- Requests are serialized by a host-side mutex in this first slice.
- Runtime restart is currently manual. A process crash does not yet trigger an autonomous supervisor restart.
- Runtime source execution and dependency resolution currently assume a development checkout; packaged sidecar lifecycle is not implemented.

## Not yet done

1. Verify the newline-framing test correction with a working CI runner and local test run.
2. Diagnose why GitHub Actions jobs were not assigned runners; inspect repository Actions settings/runner availability if the failure persists.
3. Generate and commit pnpm and Cargo lockfiles after successful dependency resolution.
4. Run TypeScript tests/typechecks, desktop build and Rust `cargo check` on a real Linux environment.
5. Add Rust host/runtime process integration tests and improve process supervision.
6. Test the app on the founder's Zorin OS machine.
7. Complete a security review of IPC, process lifecycle, filesystem permissions and same-user threat assumptions.
8. Decide whether to retain or replace candidate technologies based on actual benchmark evidence.
9. Select the first pilot venture and first end-to-end agent workflow.
10. Define budget caps, approval thresholds and quality targets.

## Immediate next actions

1. Finish the focused follow-up PR for test framing and continuity corrections.
2. Verify CI status without claiming success if runners remain unavailable.
3. Give the founder exact local test instructions and collect actual terminal results.
4. Close Phase 0 runtime lifecycle, recovery and security gaps before adding agent/model integration.

## Session handoff rule

At the end of each session, update this snapshot with verified repository/PR/commit facts, completed work and actual test results, add a dated session log, and state one exact next action.
