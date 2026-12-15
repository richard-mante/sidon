# 2026-12-15 — Agent run verification handoff

## Completed

- Added `submitAgentRunForVerification` to the trusted runtime worker store.
- The handoff requires the current worker ID and lease token, a bounded non-empty summary, and unique bounded evidence references.
- It rechecks the running run, unexpired lease, exact assignment/profile/project scope and running operation.
- It transitions the operation and run to `verifying`, appends a durable `agent.run.verifying` event with the evidence references, releases unused run budget and releases the worker lease atomically.
- It deliberately does not mark the run completed or set a finish timestamp. Independent acceptance verification is still required.

## Tests

- Added coverage for wrong-token rejection and successful handoff.
- The test asserts the run and operation enter `verifying`, the lease is released, and the event records that verification is required.
- Tests have not been executed in this environment.

## Remaining

- Implement a separately authorized verification decision and terminal transition.
- Build the actual background worker loop that discovers queued runs, claims leases, chooses a configured free model, plans within the assignment's allowlist, invokes governed tools, and submits evidence for verification.
- Do not automatically retry interrupted side effects or treat model-generated claims as independent verification.
