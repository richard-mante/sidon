# SIDON Current Project State

> Live handoff snapshot. Verify GitHub state and CI before relying on repository details.

**Last updated:** 2026-12-05  
**Project phase:** Phase 0 foundation merged; code-level follow-up corrections merged; founder-machine verification pending.

## Product direction

SIDON is a founder-first, private, software-first AI agent operations platform. It coordinates AI agents, workflows, tools and software systems. It manages agents, not people. It initially focuses on software product discovery, validation, building, deployment, maintenance and technical operations. It does not initially run physical businesses or replace human professionals.

The first installation is for the founder and supports a portfolio of independent software ventures. A configurable SaaS for other organizations is a later possibility after the founder has used SIDON in real operations and the product meets explicit readiness standards.

## Accepted foundational direction

- Portfolio scope: multiple independent software ventures.
- Controlled autonomy: agents work within explicit scopes; consequential actions require human approval.
- Hybrid deployment: local-first capabilities with optional cloud services.
- Linux-first desktop application.
- Android companion is planned; it connects to the same persistent organization/runtime.
- Voice starts with push-to-talk; wake-word is deferred until privacy and reliability are demonstrated.
- AI agents and software systems are managed; human employees are not.
- Continuous learning and self-improvement must be evidence-led, versioned, isolated, benchmarked and reversible.

See the ADR register and individual ADRs. The current code stack is a prototype candidate, not an accepted final architecture decision.

## Phase 0 implementation

- Default branch: `main`
- Implementation PR: [#3](https://github.com/richard-mante/sidon/pull/3) — **merged**
- Merge commit: `dc4dd8b17f81df1631617fdb3401f9d0ccaaed87`
- Follow-up PR: [#4](https://github.com/richard-mante/sidon/pull/4) — **merged** as `87e823958f18b10bedb82c7a4ec3ad915ecf815d`; corrected malformed-frame test delimiters and synchronized continuity documents.
- PR [#5](https://github.com/richard-mante/sidon/pull/5) — **merged** as `a01a07ca4bcfa8ab31ccb954022ffc2ac5bfa33d`; added tests for capability rotation, oversized frames and malformed JSON.
- PR [#6](https://github.com/richard-mante/sidon/pull/6) — **merged** as `20b37e32310b2e1464adfc9caa0c20beb2e1a6d2`; ensures a spawned runtime child is reaped if launch-capability transfer fails.
- PR [#7](https://github.com/richard-mante/sidon/pull/7) — **merged** as `aeb9be9dc8c3ad0b3be51d8b4fc0eadd3132b690`; applies the 64 KiB limit per protocol frame rather than per socket data chunk and tests coalesced valid frames.

Implemented:
- Tauri 2 Linux desktop shell with React/TypeScript UI.
- Rust native host that launches a separate Node.js 24 runtime process.
- Private Unix-domain socket under an application-specific data directory.
- Per-launch 256-bit capability sent over an inherited socket pair; only the descriptor number is placed in the child environment.
- Versioned newline-delimited request/response protocol.
- SQLite task persistence, Zod validation, idempotent task creation and task listing.
- Manual runtime restart and diagnostic crash simulation.
- Runtime integration tests for authentication, malformed JSON/object frames, protocol-version rejection, frame-size limits, capability rotation, validation, idempotency conflicts, task-list limits and persistence after runtime restart.
- GitHub Actions workflow for runtime tests/typechecking and Linux desktop build/Cargo check.
- Local run/test guide: [Phase 0 test guide](../implementation/phase-0-test-guide.md).

The runtime is started from TypeScript source with Node and tsx. The app is currently a development build. Packaged sidecar distribution, installer/bundle generation, multi-venture administration, agents, model calls, policy engine, audit/event outbox, backups and automatic crash supervision are not implemented.

## Verification status

- PRs #3–#7 were merged at the founder's explicit request.
- The latest observed GitHub Actions run for `main`, `47446449461`, completed with failure before runner assignment. Both jobs reported `runner_id: 0`, empty step lists and unavailable logs. The workflow is enabled; this points to runner allocation/availability, not a source-level failure.
- This does not establish that the source tests failed, but it also does not verify that they pass. CI remains **unverified**.
- No local Linux build or test has been run in this session.
- PR #6's process-launch cleanup fix is merged; it has not yet been compiled or exercised.
- Follow-up runs for PRs #5 and #6 and the latest `main` commits continue to fail before runner assignment. The latest inspected main jobs still report `runner_id: 0` and empty steps.
- The latest run inspected was `47463015208` (main, 2026-12-05 01:41 UTC); both `desktop` and `runtime` jobs failed with no execution steps or downloadable logs. Earlier detailed job responses explicitly reported `runner_id: 0`. The workflow has not reached checkout or compilation; CI remains unverified.
- The post-merge source review found two malformed-frame tests using escaped literal backslash-n sequences rather than newline frame delimiters. PR #4 corrected those test strings and was merged. The corrected tests have not been executed in a working CI runner or on the founder's machine.

## Architecture and security caveats

- The desktop renderer only calls narrow Tauri commands; it has no generic shell, filesystem or secret API.
- Runtime socket directory is set to mode 0700; socket mode 0600; SQLite database mode 0600; runtime process umask is 0077.
- Native host creates a fresh 256-bit capability per runtime launch and passes the secret over a private inherited socket pair, not CLI arguments or environment variables.
- The capability and filesystem permissions are not a complete defense against a compromised process running as the same OS user. Linux peer-credential verification and stronger sandboxing remain follow-up work.
- Requests are serialized by a host-side mutex in this first slice.
- Runtime restart is currently manual. A process crash does not yet trigger an autonomous supervisor restart.
- Runtime source execution and dependency resolution currently assume a development checkout; packaged sidecar lifecycle is not implemented.

## Not yet done

1. Resolve GitHub Actions runner allocation/availability and obtain a real CI execution.
2. Execute the capability-rotation, malformed-frame, oversized-frame and coalesced-frame regression tests.
3. Compile and test the Rust process-launch cleanup path.
4. Generate and commit pnpm and Cargo lockfiles after successful dependency resolution.
5. Run TypeScript tests/typechecks, desktop build and Rust `cargo check` on a real Linux environment.
6. Add Rust host/runtime process integration tests and improve process supervision.
7. Test the app on the founder's Zorin OS machine.
8. Complete a security review of IPC, process lifecycle, filesystem permissions and same-user threat assumptions.
9. Decide whether to retain or replace candidate technologies based on actual benchmark evidence.
10. Select the first pilot venture and first end-to-end agent workflow.

## Immediate next actions

1. Resolve Actions runner allocation and run the regression suite, including the coalesced-frame test.
2. Collect actual Zorin OS test results and fix compilation/runtime failures.
3. Compile and exercise the child-process cleanup fix.
4. Commit dependency lockfiles after successful package resolution.
5. Close Phase 0 runtime lifecycle, recovery and security gaps before adding agent/model integration.

## Session handoff rule

At the end of each session, update this snapshot with verified repository/PR/commit facts, completed work and actual test results, add a dated session log, and state one exact next action.


## Newly documented foundational systems — 2026-12-05

The founder confirmed that SIDON must have a formal, structured operating procedure for meaningful work and that each agent should have its own capability/skill profile with controlled learning over time.

Added specifications on branch `docs/operating-framework-skills-learning` (pending PR/merge at the time of this snapshot):
- `docs/operating-framework/`: universal operation lifecycle/state machine, role separation, operation contract, procedure governance, QA/evidence, exception/recovery, audit and performance.
- `docs/procedures/README.md`: SOP authoring and governance template.
- `docs/agent-skills/`: agent capability profiles, skill package/lifecycle/evaluation, experience capture and controlled learning.

These are accepted product requirements and architecture direction. They are documentation/specifications only; no corresponding runtime registry, workflow engine, approval service, learning engine or UI has been implemented yet.

The implementation plan now places these foundations before agent/model execution. Build them as logical modules in a modular monolith; keep skills, knowledge, procedures, tools, permissions and experience distinct. Skills never confer permissions. Cross-venture sharing requires explicit curation and authorization.

## Current repository verification note

- Main was freshly checked at `c5ce56e1ba8e82ee4b8b84db5578af6794b3bd34` before this documentation branch was created.
- No open PRs were returned at that check.
- No local application build/tests were run as part of this documentation work.
- Existing Phase 0 CI runner allocation issue remains unresolved and CI remains unverified.

- PR #8, **Operating Framework and Agent Skills Governance**, was merged into main as `80bb06e5d1e14db32acfbee736d75814dfae661c`. The new specifications are now canonical on main.

## Operation and capability contract implementation — pending PR

A focused implementation branch `feat/operation-domain-contracts` adds the first TypeScript/Zod schemas:
- Operation scope/intake/record, risk and lifecycle status enums, acceptance criteria, pinned procedure reference, transition command contract, exact-payload approval reference and evidence reference.
- Agent capability profile, skill definition/lifecycle, skill assignments and evaluation-result contracts.
- Runtime schema tests and architecture documentation.

This is a contract layer only. No database persistence, transition state machine enforcement, policy decision service, procedure/skill registry, learning engine or agent execution has been added. No local build/tests were run; validation is pending a working CI runner or founder-machine execution.

- PR #9, the first operation and agent-capability Zod contract slice, was merged as `a66607a487519f9df0c7429e12b446ec00ff4075`. It adds typed contracts and schema tests; no persistence or state-transition enforcement is included yet.

## Operation state machine implementation — pending PR

Branch `feat/operation-state-machine` adds the first domain service package, `@sidon/domain`, with a pure operation transition evaluator. It checks record version, source-state consistency, legal state edges and trusted guard conditions before readiness, execution, completion and partial completion. Unit tests cover stale versions, illegal jumps, authorization/budget/lease gates, QA gates and terminal states.

This is not yet connected to SQLite, runtime IPC, a policy service or approval UI. The guard values must come from trusted services; callers must not accept them directly from an agent or renderer. Persistence must validate and append transitions atomically. No local test/typecheck was run.

- PR #10, the first operation lifecycle domain service, was merged as `c433518d64db2d1bf16cfb917afef221d229f1db`. The pure evaluator is not yet connected to persistence or runtime IPC.

## Durable operation persistence — pending PR

Branch `feat/operation-persistence` adds SQLite tables and an internal runtime repository for operations, state transitions and operation events. It supports idempotent intake, classification with a pinned procedure and acceptance criteria, scoped listing/retrieval, validated transitions, optimistic concurrency and append-only history enforced by SQLite triggers. Runtime startup initializes the schema.

No operation IPC endpoints or desktop UI are exposed. Guard facts are internal trusted inputs and must come from policy/budget/lease/verification services. Authorization at every future call boundary remains mandatory. Tests were added but not run; no local build/typecheck is claimed.

- PR #11, durable operation persistence, was merged as `9560fe461b64be7c4752e8749db2beab7284a9ea`. Runtime startup now initializes SQLite operation, transition and append-only event tables; repository functions cover intake, classification, scoped listing, retrieval and guarded transitions. This is internal only; no IPC/UI exposure yet.

## Agent and skill lifecycle governance — pending PR

Branch `feat/skill-governance-state-machine` adds pure domain evaluators for skill lifecycle transitions and agent activation/suspension/retirement. Skill approval requires passing evaluation, independent review, verified provenance and compatible dependencies; advanced skills require human approval. Agent activation requires evaluation and explicit authorization. These functions are not persisted or wired to a registry, and their guard facts must come from trusted evaluation/review/authorization services, never agent or renderer input. Tests added; not run locally.

- PR #12, skill and agent lifecycle governance, was merged as `5f4b4acb24d12237e4165bbd2ce44f386ff5e9d2`. Pure lifecycle evaluators now gate skill approval/publication and agent activation/retirement; persistence and trusted review/evaluation services remain outstanding.

## Persistent agent and skill registries — pending PR

Branch `feat/agent-skill-registry` adds SQLite persistence for immutable skill versions, append-only skill lifecycle events/evaluations, immutable agent profile versions, normalized skill assignments and agent lifecycle events. Registry methods validate definitions and evaluation suite compatibility, require recorded passing evaluations, prevent authors from evaluating/approving their own skill versions, require published/monitored skills for agent assignment and gate activation on evaluation/authorization. Runtime startup initializes these tables.

The registry is internal only; no IPC endpoints or UI expose it. Agent activation guard facts still need to be provided by trusted evaluation and authorization services. No local tests/typecheck/build were run.

The registry implementation also records skill authorship and rejects self-evaluation/self-approval. Agent lifecycle histories are scoped to individual immutable profile versions, so a new proposed profile cannot reset an existing active version.

- PR #13, persistent agent and skill registries, was merged as `d98e247a6ee8df51babc7a5a49223e86fb6626ca`. Skill versions, evaluation records and agent profiles now persist with immutable versions and append-only lifecycle histories; registry methods enforce independent author/evaluator/reviewer separation and published-skill-only assignment.

## Procedure registry and operation/SOP integration — pending PR

Branch `feat/procedure-registry` adds organization-scoped immutable procedure versions, append-only reviews and lifecycle events, independent author/reviewer/approver separation, security review for high/critical procedures and human publication approval. Operation classification now rejects missing, cross-organization, unpublished, risk-incompatible or criteria-incomplete SOP references. Runtime startup initializes the Procedure Registry. No IPC/UI endpoints expose procedure authoring or operation workflows yet. Tests were added but not run locally.

- PR #14, governed procedure registry and SOP enforcement, was merged as `a8a9795b547da0122dbe84bb6dcf6d34021b1a39`. Operations can now only be classified against a published/monitored organization-owned SOP valid for the risk class and including mandatory acceptance criteria.

## Policy and approval engine — pending PR

Branch `feat/policy-approval-engine` adds a deny-by-default pure policy evaluator and SQLite storage for immutable permission grant versions, append-only grant revocations, immutable approval requests and append-only decisions/revocations. It enforces exact actor/scope/action/tool/environment matching, risk ceilings, explicit deny precedence, budget/emergency-stop gates, Class D/E approval and exact-payload/policy-version binding. Authenticated actor identity is bound to grant and approval writes. Founder direct confirmation is digest-bound.

This remains internal: no tool broker integration, agent side-effect execution, budget service, emergency-stop control, IPC endpoint or UI is connected. No local tests/typecheck/build were run.

## Policy and approval engine — pending PR

Branch `feat/policy-approval-engine` adds typed policy contracts, a deny-by-default evaluator and SQLite storage for immutable permission grant versions, append-only revocations, immutable approval requests and append-only decisions/revocations. It enforces exact actor/scope/action/tool/environment matching, risk ceilings, explicit deny precedence, budget/emergency-stop gates, Class D/E approval, exact operation/requester/payload/policy-version binding, founder identity on policy mutations and version supersession.

This is still internal. No tool broker, agent side-effect execution, budget service, emergency-stop control, IPC endpoint or UI is connected. No local tests/typecheck/build were run.

- PR #15, deny-by-default policy and approval engine, was merged as `d44e3bb5bb1ab6a94a13506064ae9433f90c525f`. The policy evaluator and grant/approval persistence are now on main; the tool broker, budgets and emergency-stop controls are still not connected.

## Budget ledger and emergency controls — pending PR

Branch `feat/budget-emergency-controls` adds versioned budgets across organization, venture, workflow, agent-run and model-call scopes; atomic reservations against every applicable limit; settlement/reconciliation and release; append-only reservation history; and founder-controlled organization/venture emergency stop/resume. Policy evaluation now combines caller restrictions with persisted budget availability and emergency-stop state. Non-zero actions without a configured matching budget are denied. No default spending thresholds were invented.

The controls are internal and not yet connected to a tool broker or UI. Tool execution remains disabled until a broker reserves budget before side effects and settles/releases afterward. Tests added but not run locally.

Budget revisions preserve their original scope and period; a new budget period requires a new ID. Existing reservations remain counted across same-period revisions. The current policy check is preflight only; the future tool broker must reserve budget atomically before side effects.
