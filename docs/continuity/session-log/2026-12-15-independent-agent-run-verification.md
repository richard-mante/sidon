# 2026-12-15 — Independent agent run verification

## Completed

- Added a durable verification decision for runs in `verifying`.
- Only a founder-authorized runtime request can currently submit the decision; the Tauri bridge now exposes `verify_agent_run`.
- Verification must include exactly one result for every acceptance criterion on the approved assignment.
- A run can be approved only when every mandatory criterion passes. Rejection requires at least one failed mandatory criterion.
- The assigned agent cannot verify its own work.
- Approval moves the operation and run to `completed` and records the finish timestamp. Rejection moves both to `failed`.
- Both outcomes append an immutable run event with verifier identity, decision, report reference and criterion evidence.

## Safety boundary

- A model-generated summary is not verification. The founder must provide the independent decision and report reference.
- The worker handoff releases the execution lease and unused budget before verification.
- This is a store/API capability; a dedicated UI review surface and background worker scheduler remain outstanding.

## Verification status

- Tests were added for independent verifier enforcement, mandatory criterion failure, successful completion and the verification handoff.
- Tests, typecheck and Rust build have not been executed in this environment.
