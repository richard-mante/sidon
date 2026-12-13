# 2026-12-13 — Durable agent run queue

## Starting point
- Based on current `main` at `30900d4c7dabb2009e057ddfd5095f884c7bfd26` (PR #174).
- The repository already had scoped assignment proposals, founder decisions, assignment/run contracts and pure lifecycle evaluators. It did not yet persist agent runs or expose run operations through the runtime/native bridge.
- Existing budget and emergency-stop stores are separate foundations; there is no worker/lease/tool-broker execution path.

## Implementation on `feat/durable-agent-run-ledger`
- Added migration 21 with workspace-scoped `agent_runs` and append-only `agent_run_events`.
- Added idempotent run queue creation for approved assignments. Only the founder who approved the assignment can queue its run; assignment scope is checked, attempt limits are enforced and an active organization/venture emergency stop blocks new queue entries.
- Added authenticated runtime operations for run creation, scoped listing and event history.
- Added Tauri commands for those operations.
- Added tests for idempotency, approval and actor checks, attempt limits, emergency stop, append-only history and schema migration.
- Updated the Agents Universe specification, README, changelog and current-state handoff.

## Merge outcome
- PR [#175](https://github.com/richard-mante/sidon/pull/175) was merged to `main` at `fb92cf0ed81d9f2b156dd5aa99d60e5b2138bc46` on 2026-12-13 18:59 UTC.
- The push workflow run [#49150251017](https://github.com/richard-mante/sidon/actions/runs/49150251017) failed in both runtime and desktop jobs. GitHub exposed no job steps or downloadable logs; the cause is unknown.

## Safety boundary
A queued record is not execution. This slice does not reserve budget, start a worker, acquire a lease, invoke a model/tool, create artifacts or mark work complete. Budget reservation is deliberately deferred until a worker is ready to claim the run, avoiding indefinite reservations for abandoned queue records. The future worker must re-check permissions, approval, budget and emergency stop immediately before side effects and must acquire a trusted lease.

## Verification
- Source and wiring were reviewed through GitHub file reads.
- Tests, TypeScript checks, frozen install, desktop build and Rust checks have **not** been executed in this environment.
- The latest inspected main push run (#49064938461) failed in runtime and desktop jobs without job steps/logs; its cause is unknown.
- Do not merge this branch until its diff is reviewed and no correctness/security blocker remains. If CI again fails without logs, report that limitation explicitly and distinguish it from local verification.

## Next step
Review the complete PR diff and branch checks. After merge, implement the worker claim/lease and recovery boundary, with worker-side budget reservation and fail-closed policy/tool checks before any actual execution.
