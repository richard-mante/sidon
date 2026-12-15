# 2026-12-15 — Agent run worker loop

## Baseline

- PR #179 and PR #180 are merged to `main`.
- PR #182 added independent founder verification of agent run evidence and is now included in this branch's base.
- This implementation was rebased onto the latest `main` after PR #182 landed, preserving its verification API and Tauri command.

## Implemented

- Added bounded oldest-first queue polling with `listQueuedAgentRuns`.
- Added `runNextQueuedAgentRun`: claim one run, load the exact assignment/active agent profile/operation, renew the lease during execution, and hand successful evidence to the independent verification stage.
- Added a lease-bound tool invoker callback. Runtime calls use the current worker ID and lease token and route through `executeAgentToolInvocation`, preserving policy evaluation, approval, budget reservation, adapter identity and durable invocation receipts.
- Added `interruptAgentRunLease`: executor/heartbeat failure marks the run interrupted, blocks the running operation for founder reconciliation, releases the lease and disables automatic retry.
- Uncertain tool receipts block verification handoff and keep the run's budget reservation held until reconciliation. Reservations are released only when there are no started/unknown receipts.
- Added internal-only `runNextAgentRun` and `startAgentRunWorker` entry points. The loop is single-instance per runtime, uses bounded polling/heartbeat intervals, propagates host shutdown and stops when the runtime server closes.
- Added tests for queue polling, successful verification handoff, executor failure, lease ownership and uncertain receipt/budget handling.

## Remaining boundary

- The model-backed executor is injected by the trusted host. Agent-specific model selection, structured planning/tool-call prompts, secure provider credential handoff and native-host automatic startup are not implemented yet.
- Do not add paid model fallback. The host must supply a model selected under SIDON's approved free/local model policy.
- Repository inventory and file reads remain separately authorized. The worker cannot bypass assignment allowlists or the durable invocation broker.

## Verification

- Tests are authored but have not been executed in this environment. No TypeScript test/typecheck or Rust build pass is claimed.
