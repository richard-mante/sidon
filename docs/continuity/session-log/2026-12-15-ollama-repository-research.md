# Session log: governed local repository research

Date: 2026-12-15

## Baseline

Continued from PR #187, which adds the runtime-owned local Ollama planning worker. This milestone is stacked on that branch.

## Implemented

- Added a repository-capable planning executor that uses the existing Ollama provider and worker lease context.
- Repository roots must be explicitly referenced in the approved assignment's `inputRefs` using `repository-root:<uuid>@<version>`.
- The executor exposes only `repository.inventory` and `repository.read`, and only when each tool appears in both the assignment's allowed tool refs and the active agent profile's tool refs.
- Model arguments are strict. Organization, venture, project, actor, action class, risk, environment, estimated cost and policy version are derived from trusted execution context, never model output.
- Every tool call goes through the existing lease-bound runtime invocation path, policy broker, durable receipt and native repository broker.
- Inventory is capped at depth 4 and 200 entries; individual file reads are capped at 8 KiB; a run can make at most 20 successful tool calls.
- Tool output is transient model context. Evidence references are generated from successful durable receipts and model-provided evidence references are checked against that exact set.
- Failed, denied, approval-required, replayed-without-output and uncertain tool outcomes stop the run. No automatic retry is performed.
- Runtime startup now selects the repository-capable executor for planning tasks.

## Explicit boundaries

- Repository access remains read-only. No file writes, shell execution, package installation, network access or deployment.
- Root references are not authority by themselves. The native broker still checks the exact registered root, project scope, version, revocation state and filesystem identity.
- Assignments without project scope, a valid root reference, or both layers of tool permission fall back to planning without repository access.
- The model may see only bounded inventory/path and redacted file content supplied by the existing inspection pipeline.
- Coding and agentic-coding task types remain queued for a future executor.

## Verification

Tests are authored but have not been executed in this environment. No TypeScript typecheck, runtime test pass or Rust build pass is claimed.
