# 2026-12-13 — Governed agent run lease slice

## Branch / PR

- Branch: `feat/governed-agent-run-leases`
- PR: [#178 — Add governed agent run leases and recovery](https://github.com/richard-mante/sidon/pull/178)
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
- No local tests, typecheck, frozen install, desktop build or Rust checks were run in this environment. Subsequent source review tightened assignment-level concurrency, grant/tool matching, authorization revalidation during heartbeats and the maximum initial lease duration.
- Phase 0 run [#49159476644](https://github.com/richard-mante/sidon/actions/runs/49159476644), associated with an earlier PR head commit, failed in runtime and desktop jobs. The job-step endpoint returned no steps, `logs_url` was null, and the job-log endpoint returned `BlobNotFound` for both jobs. Failed jobs were retried, but logs remained unavailable. No workflow run is currently visible for the latest branch head. The cause of the earlier failure is unknown.
- Do not merge this implementation until CI is green or the failure is independently diagnosed and the code is verified through an equivalent reproducible environment. Do not claim tests passed merely because tests were authored.
