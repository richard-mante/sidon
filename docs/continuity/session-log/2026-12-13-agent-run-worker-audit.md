# 2026-12-13 — Agent run worker source audit

## Starting point

- Refreshed `main` at `e05a8a711df38669500589d43436b74aafccb8a0`.
- No open pull requests were present at the start of the audit; documentation handoff PR #177 was subsequently created, reviewed and merged.
- PR #175 is merged; its implementation merge commit remains `fb92cf0ed81d9f2b156dd5aa99d60e5b2138bc46`.
- Created [issue #176](https://github.com/richard-mante/sidon/issues/176) to track the durable, governed worker and recovery lifecycle.

## Source audit findings

- `agent-run-store.ts` currently persists queue entries and append-only queue events. It has no claim, lease, heartbeat, checkpoint, cancellation, recovery or execution transition API.
- `agent_runs` stores assignment/scope, attempt, queue status, timestamps, version and idempotency key. It does not yet persist worker ownership, lease expiry, reservation group, cancellation request or checkpoint state.
- `control-store.ts` already contains budget limit, reservation, settlement/release and emergency-stop primitives. These are not yet called by a run worker.
- `policy-store.ts` contains permission grant, approval snapshot and policy evaluation foundations. There is no per-tool broker that binds these decisions to an exact side-effect payload and revalidates them at invocation time.
- Authenticated runtime routes currently support run creation, scoped listing and history only.
- Queue-time checks enforce approved assignment, approving-founder identity, assignment scope, attempt limit and emergency stop. They do not constitute execution authorization.

## CI / verification

- Latest main commit: `e05a8a711df38669500589d43436b74aafccb8a0`.
- Push workflow run [#49150356865](https://github.com/richard-mante/sidon/actions/runs/49150356865): runtime and desktop jobs failed; both returned `steps: null` and `logs_url: null`. Cause unknown.
- PR #175 merge workflow run [#49150251017](https://github.com/richard-mante/sidon/actions/runs/49150251017): runtime and desktop jobs failed with no available steps/logs. Cause unknown.
- Documentation PR #177 was merged to main as `fb9ff8c8e6bd060c85a42cfa6477377869df18c7`. Its Actions run [#49153724219](https://github.com/richard-mante/sidon/actions/runs/49153724219) failed in both jobs with no job steps/log URL; cause unknown.
- No local tests, frozen install, typecheck, desktop build, Rust checks or Zorin visual review were executed in this environment.

## Next implementation boundary

Issue #176 defines the acceptance contract for the next vertical slice: atomic worker claim, lease/heartbeat and crash recovery, atomic worker-side budget reservation, policy/permission/approval/emergency-stop revalidation, cancellation, append-only lifecycle events and concurrency/restart tests.

Actual model/tool execution remains disabled until the fail-closed broker is complete. The first enabled capability should be bounded, read-only repository inspection. Do not add a parallel task/workflow model; extend the canonical operation → assignment → run relationship.
