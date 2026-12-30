# Session log: local Ollama planning executor

Date: 2026-12-15

## Baseline

Continued the stacked agent model-routing work:
- PR #185 persists immutable local Ollama model profiles and exact-scope task assignments.
- PR #186 pins a task type and immutable model profile version to each queued agent run.
- This work is PR #187, stacked on PR #186.

## Implemented

- Added `createOllamaAgentRunExecutor`, which resolves the exact pinned model profile supplied by the worker execution context.
- The first executor is deliberately limited to `planning`. It supplies bounded assignment/operation objectives and acceptance criteria to the configured local Ollama model.
- Added strict JSON result validation. Evidence references must be empty because this executor does not inspect sources or call tools.
- Extended the Ollama provider with caller cancellation, bounded timeout/output settings, JSON response mode, and profile temperature/top-p settings.
- Started the worker from the runtime process entry point, not from renderer RPC or the generic server test harness.
- Runtime shutdown now stops and awaits the worker before closing the runtime server and database.
- Added SQL-side queue filters for supported task types and pinned model profiles, so unsupported/unconfigured older runs do not starve configured planning runs.
- Added tests for provider options/cancellation, executor validation, task capability filtering, and queue filtering.
- Updated architecture documentation.

## Explicitly not implemented

- Repository root discovery in the worker context.
- Model-generated tool calls or tool schema exposure.
- Policy request construction for model-generated tools.
- Repository inventory/read dispatch from the executor.
- Coding or agentic-coding execution.
- Hosted model inference or paid fallback.

The existing native repository broker and governed tool invocation path remain in place but are not exposed to this planning executor. The next safe milestone is to make verified root metadata available to the worker through a separately authorized native/runtime boundary, then add tool invocation using runtime-derived policy metadata.

## Verification

Tests and typechecks are authored but have not been run in this environment. No passing test, TypeScript build, or Rust build is claimed.
