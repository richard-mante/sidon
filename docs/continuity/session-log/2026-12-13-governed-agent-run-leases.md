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
- The assignment's maximum cost is reserved against applicable active budgets before the run is marked running. Reservation and claim share the same outer transaction.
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
- Latest Phase 0 run [#49163445280](https://github.com/richard-mante/sidon/actions/runs/49163445280) targets the exact PR head `f35c51d6d8c84019bf4a0b8770257ef43cd3a3bf`. Both jobs failed almost immediately. The raw GitHub jobs response reports `steps: []`, `runner_id: 0`, `runner_name: ""`, and no runner group for both jobs. Their job-log URLs are null and the connector log endpoint returns `BlobNotFound`. This is stronger evidence that the jobs failed before a runner was assigned; it is not evidence of a source-level test failure. The exact platform/account cause remains unknown.
- The workflow file `.github/workflows/phase-0.yml` is identical on `main` and `implementation/agent-run-leases`. It has normal checkout/setup/install/test/typecheck/build steps. Since the failed jobs have no runner and no steps, changing application code or workflow commands would not address a demonstrated failure.
- PR #179 remains open and unmerged. Do not merge until CI runs on an assigned runner and passes, or an equivalent reproducible environment independently verifies the changes. Do not claim tests passed merely because tests were authored.


### Follow-up verification — latest commit

- The latest branch head is `31f0c569e66d280fb9522a691a6eb15ed26001b4`. Both expected workflow triggers ran for this exact SHA: push run [#49164061413](https://github.com/richard-mante/sidon/actions/runs/49164061413) and pull-request run [#49164065698](https://github.com/richard-mante/sidon/actions/runs/49164065698).
- All four jobs (runtime and desktop in each run) completed as failures within approximately 1–3 seconds. Raw job metadata for each reports `steps: []`, `runner_id: 0`, empty `runner_name`, and zero/empty runner-group fields. The job-steps endpoint returns empty arrays; downloadable logs return `BlobNotFound`.
- Both triggers target the same branch head and PR #179. This independently reproduces the pre-runner failure on both push and pull-request events. It still does not identify the precise GitHub/account/platform cause and provides no source-level test output.
- No application or workflow changes were made in response. PR #179 remains unmerged pending an assigned runner and passing checks, or equivalent reproducible verification.
