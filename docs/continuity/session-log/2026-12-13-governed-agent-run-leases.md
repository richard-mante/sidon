# 2026-12-13 — Governed agent run lease slice

## Branch / PR

- Active branch: `implementation/agent-run-leases`
- Active PR: [#179 — Governed agent run leases and recovery](https://github.com/richard-mante/sidon/pull/179)
- PR #178 was closed as superseded; its implementation and tests are preserved in PR #179.
- Tracks [issue #176](https://github.com/richard-mante/sidon/issues/176).

## Implemented in this slice

- Schema migration 22 creates one lease record per run and append-only lease events.
- Worker claim uses an immediate SQLite transaction and a compare-and-swap update of the queued run version.
- Claim validates the run/assignment scope, original queued assignment version, founder approval, operation state, exact agent profile version and active lifecycle, permission-grant version/status/expiry/subject/scope, tool refs and risk ceiling, assignment attempt limit, single-active-run-per-assignment constraint and emergency stop.
- The assignment's maximum cost is reserved against applicable active budgets before the run is marked running. Reservation and run claim share the same outer transaction.
- Lease tokens are random one-time values; only SHA-256 digests are persisted and comparisons use constant-time equality.
- Heartbeats require the current worker/token pair, an unexpired lease, active authorization and no emergency stop. The lease cannot extend beyond the assignment's maximum duration.
- Expired leases are interrupted, their unused reservation is released and the outcome is appended to run/lease history.
- Automatic retry is deliberately disabled: without side-effect receipts and adapter reconciliation, retrying an expired worker could duplicate external work.
- Action-specific environment restrictions and separate approvals are deliberately deferred to the per-side-effect broker; a run claim is not an action authorization.
- The lease store does not invoke a model, tool, shell command or external side effect.

## Remaining work

- Cancellation requests and checkpointed graceful shutdown.
- A fail-closed per-side-effect policy broker that binds current grant/approval/policy state to an exact payload digest and rechecks immediately before invocation.
- Durable side-effect receipts/idempotency, checkpoints, retry/reconciliation policy, worker supervisor and startup recovery.
- Model/tool traces, artifacts, evidence and independent acceptance verification.
- First bounded read-only repository-inspection capability, only after the broker is in place.

## Verification

- Tests were added for claim/one-owner behavior, concurrent assignment run exclusion, token hashing, heartbeat, stale token rejection, expired lease recovery, reservation release, missing/revoked grants, missing budget, emergency stop, append-only lease events and migration bootstrap/reopen.
- No local tests, typecheck, frozen install, desktop build or Rust checks were run in this environment. The tests remain authored but unexecuted.
- Phase 0 run [#49159902053](https://github.com/richard-mante/sidon/actions/runs/49159902053) is associated with the current PR head. Both runtime and desktop jobs completed with failure, but the job API returned no steps and null log URLs. The earlier run [#49159847334](https://github.com/richard-mante/sidon/actions/runs/49159847334) had the same symptom. This establishes that the current workflow attempts are not providing actionable step-level CI evidence; it does not establish whether the cause is runner provisioning, GitHub Actions infrastructure, or a workflow problem.
- The checked-in `.github/workflows/phase-0.yml` is identical on `main` and `implementation/agent-run-leases`; it defines checkout, pnpm setup/install, runtime tests/typecheck, desktop build and Rust checks. No workflow change has been made because the available job metadata does not identify a failing step.
- PR #179 remains open and unmerged. Do not merge until CI is green or the failure is independently diagnosed and the code is verified through an equivalent reproducible environment. Do not claim tests passed merely because tests were authored.
