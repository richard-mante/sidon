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


### Repository-wide control comparison

- Checked the latest available Phase 0 run on `main`, not only the feature branch: [#49153817046](https://github.com/richard-mante/sidon/actions/runs/49153817046), for baseline SHA `f89c75273a8438e6821deb6d734ac6b38fcdb8ff`.
- Both baseline jobs (desktop and runtime) also completed as failures within 2–3 seconds. Raw job metadata reports `steps: []`, `runner_id: 0`, empty runner name and no runner group, matching the feature-branch failures.
- A second main-branch run [#49153780118](https://github.com/richard-mante/sidon/actions/runs/49153780118) shows the same two-job failure pattern. This establishes that the failure is not isolated to PR #179 or its changed code. It points to a repository/workflow/account-level runner allocation or Actions configuration problem, but the available evidence does not identify which one.
- Repository metadata confirms the repository is not disabled and Actions run records continue to be created. The Actions permissions endpoint is not exposed by the available GitHub integration, so workflow permissions/runner settings could not be inspected here.
- Do not alter application code or add retries to address this symptom. Restore/inspect Actions runner availability and repository Actions settings first, then run a known-good `main` baseline before using CI to judge PR #179.


### Follow-up verification — 21:35 UTC

- Refreshed PR #179 at head `16476f3bda7dcf8329ea7069c9701d3914677ac1`. The PR remains open, unmerged, and based on main at `f89c75273a8438e6821deb6d734ac6b38fcdb8ff`.
- New pull-request workflow run [#49166479713](https://github.com/richard-mante/sidon/actions/runs/49166479713) again failed both runtime and desktop jobs. The jobs endpoint returned `steps: null` for both jobs; the steps endpoint returned empty arrays, and fetching the runtime job log returned `BlobNotFound`.
- This is consistent with the previously observed pre-runner failure. It does not establish whether the PR code or tests pass. No local checkout or executable test environment is available in this session.
- Re-read `.github/workflows/phase-0.yml` on the feature branch: it remains the same ordinary Ubuntu-hosted workflow shape as main. No workflow edits are justified by the available evidence.
- Keep PR #179 unmerged. The next useful action is restoring GitHub-hosted runner execution / checking repository Actions settings, then obtaining a passing main baseline and running the PR checks. Until then, do not stack further runtime lifecycle work on top of unverified lease code.


### Static review note — project scope semantics

- Static review found that `agentCapabilityProfileSchema.scope` carries both venture IDs and project IDs, but `assertAssignmentCanStart` currently checks the profile's organization and venture membership without checking a project-scoped assignment against `profile.scope.projectIds`.
- The intended meaning of an empty `projectIds` list is not explicit in the inspected contract/tests (for example, venture-wide authority versus no project-level authority). Do not silently assume either interpretation. Before enabling the worker or approving this slice, define the semantics and add tests for both a project explicitly in scope and a project outside scope; enforce the chosen rule at claim and heartbeat time.
- This is a static review observation, not an executed test failure. It does not authorize broader tool execution.


### Project authorization semantics — explicit fail-closed rule

- A venture-scoped assignment (no `projectId`) remains bounded by the agent profile's `ventureIds`.
- A project-scoped assignment requires that exact project ID to appear in the immutable agent profile's `scope.projectIds`.
- An empty `projectIds` list therefore grants no project-scoped assignment authority; it does not expand to every project in the venture.
- Assignment creation rejects out-of-profile project scopes. Worker claim and every heartbeat repeat the check against the exact profile version, so a queued assignment cannot bypass the boundary.
- Added authored tests for explicitly allowed project access, outside-project denial, empty-list denial, heartbeat revalidation, and assignment-creation denial. These tests have not yet been executed because the repository's Actions jobs are failing before runner assignment and no local checkout is available.


### Project-scope implementation follow-up — 22:05 UTC

- Implemented explicit project membership enforcement in `createAgentAssignment`: a project-scoped assignment is rejected unless its exact project ID appears in the selected immutable profile's `scope.projectIds`.
- Implemented the same check in worker authorization revalidation. It runs at lease claim and on every heartbeat because both paths call `assertAssignmentCanStart`.
- The rule is fail-closed for project-scoped work: an empty `projectIds` list means no project-scoped assignment authority. Venture-scoped assignments continue to be governed by `ventureIds`.
- Added tests for an explicitly allowed project (claim and heartbeat), a project outside the list, an empty list, and rejection at assignment creation. These are authored tests only; no execution result is available.
- Updated PR #179 with this decision and implementation note.
- Latest branch head: `482c392cd9cf43a5d23a615cfebed44a1db054df`; compare against `main`: 34 commits ahead, 0 behind.
- Latest pull-request workflow run [#49169866191](https://github.com/richard-mante/sidon/actions/runs/49169866191) again failed both jobs before runner assignment. Raw job metadata reports `runner_id: 0`, empty runner names/group, and empty step arrays. No logs are available. This still blocks source-level verification.
- PR #179 remains open and unmerged. Do not stack cancellation, shutdown, broker, or execution functionality on this lease slice until CI has real runner execution or equivalent local verification is performed.


### Operation lifecycle enforcement follow-up — 22:20 UTC

- Static review found that lease claim previously rejected a list of terminal/blocked operation states but did not require the operation to be `ready`. That could allow a lease to be acquired while the operation was only classified or planning.
- Updated worker authorization to require `ready` at first claim and `running` for subsequent heartbeats.
- Claim now transitions the operation from `ready` to `running` through the existing operation state machine, with the execution-lease and authorization guards satisfied inside the same SQLite immediate transaction as the run claim.
- Expired-lease recovery now transitions the linked operation from `running` to `blocked` before marking the run interrupted, preserving the need for reconciliation/founder review rather than leaving an operation falsely marked as running.
- Added test coverage for rejecting a classified operation without consuming budget or changing the queued run, successful ready-to-running transition, and running-to-blocked transition on recovery. Updated the worker fixture to set an explicit low risk value required by permission risk checks.
- These tests are authored but unexecuted; no claim of a passing build or test suite is made.


### Follow-up static review — 22:35 UTC

- Re-read the complete lease claim, heartbeat and expired-lease recovery paths, the assignment approval/queue path, budget reservation helpers and the operation state machine at the current branch head.
- Confirmed the operation state machine explicitly permits `ready → running` only with authorization and an execution lease, and permits `running → blocked` for recovery without claiming the operation completed. The worker passes those guards only after checking the linked operation state.
- Confirmed the nested store transactions execute inside the worker's outer immediate SQLite transaction; better-sqlite3 implements nested transactions with savepoints, so reservation, run status, operation transition, lease row and append-only events roll back together if a later step throws.
- Confirmed the queue attempt counter starts at 1 and the claim check rejects attempts greater than the assignment's configured maximum; no automatic retry path is introduced by lease recovery.
- No additional source change was justified by this read-only pass. This is static inspection only, not proof of runtime correctness; migration, transaction behavior and test suite still need execution.
- Refreshed the latest commit's push workflow record [#49170700127](https://github.com/richard-mante/sidon/actions/runs/49170700127): it remains failed. Combined commit status contains no status contexts. This does not change the existing finding that GitHub Actions has not provided runner-backed test output.
- PR #179 remains open and unmerged. Do not start the policy broker or model/tool execution until this slice has reproducible verification.


### Follow-up static review — migration and recovery pass (00:07 UTC, 2026-12-14)

- Reviewed the complete migration registry, database bootstrap, migration 22 initializer, lease claim/heartbeat/recovery implementations, and the existing database bootstrap/reopen tests.
- Confirmed migration 22 is applied after migration 21 creates `agent_runs`; the lease tables have the expected foreign-key parent, and lease/run event streams have update/delete rejection triggers.
- Confirmed database migrations are individually transactional and the migration version is advanced only after the initializer completes. The bootstrap test asserts schema version 22 and reopen idempotency.
- Confirmed lease recovery is transactionally ordered: operation is blocked, unused reservation is released, run is interrupted, lease is marked released, and append-only events are recorded. A failure in any step rolls the complete recovery transaction back.
- Confirmed heartbeat uses an immediate transaction, checks the same worker/token and unexpired lease again in its conditional update, and caps expiry at the assignment's absolute maximum duration.
- No additional source change was justified by this static pass. These findings do not establish that migrations or SQL execute successfully; tests remain unexecuted.
- Fresh PR metadata now reports `mergeable: true` but `mergeable_state: unstable`. The latest checks for exact head `7bf6b5b3c6c3b88f4d8af68af3c0df2707761525` (push run [#49174224419](https://github.com/richard-mante/sidon/actions/runs/49174224419), PR run [#49174229163](https://github.com/richard-mante/sidon/actions/runs/49174229163)) still fail in 1–2 seconds. Both jobs in each run report `runner_id: 0`, empty runner names and `steps: []`; no source-level output is available.
- PR #179 remains open and unmerged. Do not merge based on the mergeable flag while checks are failing and no test output exists.


### CI follow-up — latest documentation commit (00:08 UTC, 2026-12-14)

- The documentation-only commit `e9d6a69fe0351575c3fb1cbc7df7620af147e1d8` triggered Phase 0 push run [#49182997904](https://github.com/richard-mante/sidon/actions/runs/49182997904).
- The run initially appeared queued, but completed two seconds later with both runtime and desktop jobs failed. Raw job metadata again reports `runner_id: 0`, empty runner names/group, and `steps: []`; there is no source-level output.
- The branch remains 42 commits ahead and 0 behind main. Main remains at `f89c75273a8438e6821deb6d734ac6b38fcdb8ff`.
- PR metadata was refreshed; GitHub's mergeability field is inconsistent across refreshes (one response reports mergeable true / unstable; a later response reports mergeable false). Treat mergeability as unresolved and do not attempt a merge while checks fail before runner assignment.
- The static migration/recovery review found no further justified source edits. No tests, typecheck, or build have been executed. PR #179 remains open and unmerged.



### Follow-up static review — zero-cost budget coverage

- Reviewed the assignment cost contract and shared budget helpers against issue #176's explicit requirement that a missing or mismatched budget must block a run.
- The contract currently permits `limits.maxCost.amount = 0`. The lease claim skips `reserveActionBudget` entirely for a zero ceiling. Independently, `reserveActionBudget` returns before checking for applicable active budget limits when its amount is zero, and `isBudgetAvailable` returns `true` before checking whether any budget covers the scope.
- Therefore, a zero-cost assignment can acquire a lease without any active budget configuration. This is inconsistent with the issue's fail-closed budget-coverage requirement, even though the lease layer does not yet invoke a model or tool.
- This is a static contract/path finding, not an executed test failure. I have not changed the shared budget helper yet: its callers and intended semantics for explicitly free local-model work need to be traced before changing a shared policy primitive.
- Required resolution before any execution is enabled: make budget coverage mandatory even when the approved cost ceiling is zero, persist an auditable zero-value reservation (or reject zero-cost assignments until an explicit free-execution budget policy exists), and add claim/policy tests proving missing coverage fails closed. Preserve the user's free-model-only policy without silently treating zero as unlimited or exempt from budget governance.
- No model/tool execution is enabled. PR #179 remains open and unmerged pending reproducible verification and resolution of this finding.


### Zero-cost budget governance correction

- Fixed the shared budget primitives so a zero-cost action no longer bypasses active-budget coverage checks. `isBudgetAvailable` now resolves applicable limits and validates currency/capacity for zero amounts; `reserveActionBudget` now creates a zero-value reservation and append-only `reserved` event instead of returning early.
- Updated worker lease acquisition to always create a reservation group, including explicitly zero-cost work. This preserves free local-model execution while requiring an active configured budget and retaining an auditable reservation lifecycle.
- Added regression coverage in `policy-store.test.ts` for covered and uncovered zero-cost actions, and in `agent-run-worker.test.ts` for lease claim behavior with and without budget coverage.
- Static inspection confirms the reservation schema permits zero amounts, and the existing release path can append a release event for a zero-value reservation.
- These tests have been authored but not executed. No CI pass is claimed; the repository's runner-allocation issue remains a verification blocker. PR #179 remains unmerged.


### Follow-up policy review — bind approvals to cost ceilings

- Static review of the action policy engine found that approval matching bound the operation, scope, requester, action type, payload digest and policy version, but did not compare the action's estimated cost with the cost recorded in the founder's approval request.
- This could permit a higher estimated cost to reuse an approval issued for a lower amount, provided the independent budget check still passed.
- Updated approval matching so the action currency must match the approved currency (case-insensitively), and the action's estimated amount must not exceed the approved amount. Lower estimates remain valid within the approved ceiling.
- Added regression coverage for a lower cost within the approved ceiling, a higher cost, and a different currency. The latter two must return APPROVAL_PAYLOAD_MISMATCH.
- Changes are committed on implementation/agent-run-leases; the tests are authored but remain unexecuted. No build, typecheck or test pass is claimed.
- This check supplements rather than replaces the independent live budget check. The future side-effect broker must still recompute and enforce current budgets immediately before invocation.
- PR #179 remains open and unmerged pending runner-backed verification or equivalent reproducible local verification.


### Exact action-payload digest foundation

- Added `apps/runtime/src/action-payload.ts` with deterministic JSON canonicalization and SHA-256 hashing for tool payloads.
- Object keys are sorted; array order is preserved. The serializer rejects values that ordinary JSON serialization could omit or coerce, including undefined values, functions, symbols, BigInt, non-finite numbers, sparse arrays, accessors, custom prototypes and cyclic references.
- Payload nesting is bounded to 64 levels and canonical UTF-8 input is limited to 1 MiB by default.
- Digests are domain-separated with the explicit `sidon-json-c14n-v1` version prefix so a future canonicalization change can be introduced without silently reinterpreting existing approvals or receipts.
- Added `assertActionPayloadDigest`, which validates the expected SHA-256 format, recomputes the versioned digest from the supplied payload and compares digest bytes with a constant-time comparison.
- Added regression tests for insertion-order invariance, array-order sensitivity (including multi-digit indices), changed payload values, invalid JSON values, cycles, accessors, symbols, prototypes, depth/size limits and digest mismatch.
- Important integration boundary: the existing policy evaluator still receives a digest field, not the raw tool payload. This utility is a building block, not yet a complete broker. The broker must call `assertActionPayloadDigest` on the exact adapter input before policy evaluation and before any side effect; callers must never be allowed to choose the digest independently of the payload.
- No model or tool execution was enabled by this change. Tests have been authored but not executed in this environment.


### Governed tool authorization boundary — schema 23

- Added `tool-invocation-broker.ts` and migration 23. The broker accepts the actual structured tool payload separately from the policy request, canonicalizes it, computes its own versioned SHA-256 digest, and overwrites any caller-supplied digest field before schema validation and policy evaluation.
- The policy decision is evaluated against current stored permission grants, founder approval state, active budget coverage and emergency-stop state inside an immediate SQLite transaction.
- Both allow and deny outcomes are persisted as immutable authorization records with append-only evaluation events. The normalized policy request (including exact computed digest, scope, environment, risk, cost and policy version) is retained for audit; raw tool payload content is deliberately not persisted.
- Authorization idempotency keys cannot be reused. Repeated attempts must be explicit and create a new audit record rather than silently replaying an old allow decision.
- Added tests for an allowed bounded read, approval mismatch when the submitted payload differs from what the founder approved, successful exact-payload approval, emergency-stop denial, missing-budget denial for zero-cost work, caller-supplied digest override attempts, idempotency-key reuse and malformed payload rejection.
- Database bootstrap/reopen tests now assert schema version 23 and the new authorization tables.
- Critical boundary: this is an authorization decision/audit layer, not an execution dispatcher. It does not issue a reusable execution capability or call adapters. The next slice must add one-use invocation intents, durable side-effect receipts, adapter idempotency contracts and interrupted-invocation reconciliation; policy must be re-evaluated immediately before dispatch.
- Tests and typecheck are authored but have not been executed in this environment. No runtime verification is claimed.


### Durable side-effect receipt lifecycle

- Extended migration 23 with durable `tool_invocation_receipts` and append-only `tool_invocation_receipt_events`.
- `beginToolInvocation` accepts only a previously allowed authorization, recomputes and verifies the exact payload digest, requires the adapter reference to equal the authorized tool reference, and re-evaluates current grant/approval/budget/emergency-stop state inside an immediate transaction immediately before returning a one-use dispatch signal.
- A new invocation starts with a unique idempotency key and a durable `started` receipt. Reusing that key returns the existing receipt with `dispatch: false`; it never authorizes a second dispatch. A mismatched key binding fails closed.
- `completeToolInvocation` records bounded JSON receipt metadata and transitions a started invocation to succeeded or failed. Receipt identity is immutable, state transitions are constrained, and receipt events cannot be updated or deleted.
- `recoverInterruptedToolInvocations` marks unfinished started receipts as `unknown`. Unknown invocations are not retried automatically; `reconcileUnknownToolInvocation` requires a trusted founder/system identity and a reason before recording a reconciled succeeded/failed outcome.
- The adapter contract is still a boundary, not an implemented adapter: dispatch code must pass the durable idempotency key to an adapter/provider that enforces idempotency, and unknown outcomes must be checked against an external operation log before reconciliation. This store does not call adapters itself.
- Added tests for one-use dispatch signaling, idempotency replay, payload/adapter mismatch, grant revocation between authorization and dispatch, successful completion, immutable receipt history, interrupted-call recovery and explicit reconciliation. Database bootstrap tests assert both receipt tables exist at schema version 23.
- Tests and typecheck remain unexecuted. No execution pass is claimed.


### Runtime startup recovery integration

- Wired `recoverInterruptedToolInvocations` into `startRuntimeServer` immediately after opening/migrating the runtime database and before the local socket begins accepting requests.
- This ensures a prior runtime process that stopped while an adapter call was in flight does not silently leave that call marked as running. Its durable receipt is changed to unknown and must be reconciled; no adapter is automatically called again.
- Added a server integration test that seeds an unfinished invocation, restarts the runtime server, and verifies the receipt transitions from started to unknown with both events preserved.
- This recovery assumes the native host's single runtime-server ownership model. The runtime server already owns and removes the local socket path during startup/shutdown.
- The adapter dispatcher is still not connected. This slice establishes the persistence/recovery contract it must obey.


### Agent lease binding and reserved-budget consumption

- Added `assertAgentRunLeaseForInvocation` to the run worker. Immediately before agent dispatch it verifies the current worker/token pair, unexpired unreleased lease, running run, approved assignment, exact active profile version, active permission grants, operation state/version, emergency stop, maximum duration, agent identity, operation scope and allowed tool reference.
- Agent tool authorizations now require an `agentRunId` and the exact budget reservation group created by that run's lease. Dispatch requires the matching live worker ID and lease token; the lease's reservation group must equal the group bound to the authorization.
- Added `isBudgetReservationAvailable`: policy can consume an existing run reservation without double-counting it as a second budget charge. It verifies every currently applicable active budget version is represented by a live reservation for the same operation/scope/currency, that the reservation covers the action estimate, and that the budget is not already overcommitted.
- `evaluateStoredPolicyAction` accepts the reservation group context. The broker stores the group on the immutable authorization and reuses it during pre-dispatch revalidation.
- Human-triggered tool actions continue to use ordinary live budget availability; agent actions cannot authorize without run context and reserved budget.
- Added an end-to-end store test that claims a real agent run, authorizes a read against its reserved budget, revalidates the exact live lease, starts a one-use invocation and records its receipt. A second test rejects a wrong lease token before any receipt is created.
- The broker still does not call an adapter. The returned `dispatch: true` is a one-use durable start signal; replay returns `dispatch: false`. A future adapter dispatcher must consume that signal exactly once and pass the same idempotency key through to an idempotent adapter.
- Tests/typecheck remain unexecuted. These are authored integration tests, not runtime verification.


### Adapter registry and implementation-version binding

- Added a typed `ToolAdapterRegistry` that accepts only explicitly registered adapters, requires a bounded reference/version and an idempotency-key contract, validates adapter inputs with Zod, and rejects schemas that silently transform the already-authorized payload.
- Added `dispatchAuthorizedToolInvocation`: it resolves the exact authorized tool, checks the adapter version, asks the broker for a one-use durable dispatch receipt, invokes the adapter only when `dispatch: true`, and records the adapter result.
- A successful adapter result becomes a succeeded receipt. A failure explicitly classified by the adapter as having no side effect becomes failed. Exceptions or uncertain outcomes become unknown; the dispatcher never automatically retries them.
- Adapter implementations receive the exact durable idempotency key and receipt ID. Replays return the existing receipt without invoking the adapter again.
- Authorization digests now bind the adapter reference, adapter version and canonical payload together. Founder approval must use `createToolInvocationPayloadDigest(toolRef, adapterVersion, payload)`; an adapter version change therefore invalidates the old digest/approval match.
- Adapter versions are stored in immutable authorization records and invocation receipts. The registry rejects version drift before invocation, and an idempotency key cannot be reused against a different adapter version.
- Updated the server recovery fixture for the version-pinned authorization/receipt schema. Tests cover successful adapter dispatch, replay without a second call, uncertain adapter failure, rejection of payload-schema normalization and adapter-version drift before any receipt is created.
- The registry is an internal runtime capability only; no production adapter is registered yet and no runtime RPC exposes arbitrary adapter invocation. The first real adapter should be the bounded read-only repository inspector, with a trusted workspace-root mapping and strict path containment.
- Tests and typecheck remain unexecuted in this environment. No build or runtime pass is claimed.
