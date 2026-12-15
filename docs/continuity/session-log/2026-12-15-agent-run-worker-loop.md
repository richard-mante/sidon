# 2026-12-15 — Agent run worker loop

## Repository baseline

- PR #179 (durable run leases, repository roots, safe reader, broker and inspection policy) is merged into `main`.
- PR #180 (governed repository inventory broker operation and runtime adapter) is merged into `main` at merge commit `6dcc23210afd37459976bedc9f4dff0f7d389734`.
- At the start of this slice, `main` was `4d9f6eeeaab8ebcca4770ed5810e3883bcbc8786` and there were no open PRs.

## Implemented on `implementation/agent-run-leases`

- Added bounded oldest-first queue polling with `listQueuedAgentRuns`.
- Added `runNextQueuedAgentRun`: claims one queued run, loads its exact assignment/active agent profile/operation, renews the lease during execution, and hands successful summary/evidence references to the existing independent verification transition.
- Added a lease-bound tool invoker callback. The server binds every call to the current worker ID and lease token and routes it through `executeAgentToolInvocation`, preserving policy evaluation, approval, budget reservation, adapter identity, durable receipts and replay rules.
- Added `interruptAgentRunLease`: on executor/heartbeat failure it marks the run interrupted, blocks the running operation for founder reconciliation, releases the reservation only when no tool receipt is started/unknown (otherwise it holds the reservation for reconciliation), and explicitly disables automatic retry.
- Verification handoff now rejects any run with a started/unknown tool receipt, preventing a worker from presenting incomplete side effects as verified work.
- Added internal-only `runNextAgentRun` and `startAgentRunWorker` runtime entry points. The polling loop is single-instance per runtime, has bounded polling/heartbeat intervals, propagates host shutdown and is stopped when the runtime server closes.
- Added tests for bounded queue polling, successful lease-to-verification handoff, conservative executor failure handling, and rejecting interruption by a non-owner.
- Updated repository-access architecture documentation.

## Boundaries / next work

- The runtime worker orchestration is now connected to governed tool dispatch, but the model-backed executor itself is injected by the trusted host. No agent-specific model-selection policy, structured planning/tool-call driver, or native-host startup wiring is implemented yet.
- Do not introduce paid model fallback. The host must supply a model selected under SIDON's approved free/local model policy and secure credential handling.
- The native host does not yet start this loop automatically. It must provide the trusted executor before calling `startAgentRunWorker`.
- Repository inventory and file reads remain separately authorized; the worker cannot bypass assignment allowlists or the durable invocation broker.
- Tests are authored but not executed here. No TypeScript test/typecheck or Rust build pass is claimed.
