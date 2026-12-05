# SIDON Current Project State

> Live handoff snapshot. Verify GitHub and CI again before relying on time-sensitive status.

**Last updated:** 2026-12-05  
**Default branch:** `main`  
**Latest verified main commit:** `d44e3bb5bb1ab6a94a13506064ae9433f90c525f`  
**Project phase:** foundational domain and governance services are being established; runtime integration and founder-machine verification remain outstanding.

## Product direction

SIDON is a founder-first, private, software-first AI agent operations platform. It coordinates AI agents, workflows, tools and software systems; it does not manage people. One installation supports multiple independent software ventures, with venture data and authority isolated by default. SaaS is a later possibility after real-world use and readiness evidence.

Accepted direction includes controlled autonomy, explicit permissions and budgets, human approval for consequential actions, Linux-first desktop, hybrid/local-first deployment, Android companion later, and push-to-talk voice before any wake-word feature. The Phase 0 stack remains a prototype candidate rather than a final technology decision.

## Merged repository work

All PRs #1–#15 are closed and merged. No open PRs were returned in the latest repository check.

| PR | Work | Merge commit |
|---|---|---|
| #1 | Founder-first product baseline | See PR |
| #2 | Technical foundation evaluation and continuity | See PR |
| #3 | Phase 0 desktop/runtime implementation | `dc4dd8b17f81df1631617fdb3401f9d0ccaaed87` |
| #4 | Phase 0 test framing and continuity corrections | `87e823958f18b10bedb82c7a4ec3ad915ecf815d` |
| #5 | Runtime IPC regression hardening | `a01a07ca4bcfa8ab31ccb954022ffc2ac5bfa33d` |
| #6 | Runtime child cleanup on launch failure | `20b37e32310b2e1464adfc9caa0c20beb2e1a6d2` |
| #7 | Per-frame IPC size limit and coalesced-frame test | `aeb9be9dc8c3ad0b3be51d8b4fc0eadd3132b690` |
| #8 | Operating Framework and Agent Skills governance docs | `80bb06e5d1e14db32acfbee736d75814dfae661c` |
| #9 | Operation and agent-capability contracts | `a66607a487519f9df0c7429e12b446ec00ff4075` |
| #10 | Operation lifecycle state machine | `c433518d64db2d1bf16cfb917afef221d229f1db` |
| #11 | Durable operation persistence and append-only history | `9560fe461b64be7c4752e8749db2beab7284a9ea` |
| #12 | Agent and skill lifecycle governance | `5f4b4acb24d12237e4165bbd2ce44f386ff5e9d2` |
| #13 | Persistent agent profiles and skill registry | `d98e247a6ee8df51babc7a5a49223e86fb6626ca` |
| #14 | Governed procedure registry and SOP enforcement | `a8a9795b547da0122dbe84bb6dcf6d34021b1a39` |
| #15 | Deny-by-default policy and approval engine | `d44e3bb5bb1ab6a94a13506064ae9433f90c525f` |

PR links: [#1](https://github.com/richard-mante/sidon/pull/1) · [#2](https://github.com/richard-mante/sidon/pull/2) · [#3](https://github.com/richard-mante/sidon/pull/3) · [#4](https://github.com/richard-mante/sidon/pull/4) · [#5](https://github.com/richard-mante/sidon/pull/5) · [#6](https://github.com/richard-mante/sidon/pull/6) · [#7](https://github.com/richard-mante/sidon/pull/7) · [#8](https://github.com/richard-mante/sidon/pull/8) · [#9](https://github.com/richard-mante/sidon/pull/9) · [#10](https://github.com/richard-mante/sidon/pull/10) · [#11](https://github.com/richard-mante/sidon/pull/11) · [#12](https://github.com/richard-mante/sidon/pull/12) · [#13](https://github.com/richard-mante/sidon/pull/13) · [#14](https://github.com/richard-mante/sidon/pull/14) · [#15](https://github.com/richard-mante/sidon/pull/15)

## Implemented foundations

### Desktop and runtime spike
- Tauri 2 desktop shell, React/TypeScript UI and Rust native host.
- Separate Node.js/TypeScript runtime launched by the native host.
- Authenticated local Unix socket; per-launch capability delivered over an inherited private channel.
- Versioned newline-delimited protocol with frame-size checks.
- SQLite task persistence, Zod validation, idempotent task creation/listing.
- Runtime restart and diagnostic crash simulation.

### Operating Framework
- Operation and capability Zod contracts.
- Pure operation state-transition evaluator with legal edges, optimistic version checks and trusted guard requirements.
- SQLite operation intake, classification, retrieval, scoped listing and transitions.
- Append-only operation transition/event history, idempotent intake and optimistic concurrency.
- Versioned, organization-scoped Procedure Registry with immutable versions, append-only reviews/lifecycle events, author/reviewer/approver separation, high/critical security review and human approval before publication.
- Operation classification requires a published/monitored SOP in the same organization, compatible with risk and mandatory acceptance criteria.

### Agent skills and capability
- Skill and agent lifecycle domain evaluators.
- Persistent immutable skill versions, evaluation records, agent profile versions and normalized skill assignments.
- Append-only lifecycle histories.
- Independent author/evaluator/reviewer/approver controls and published-skill-only assignments.
- Profile lifecycle is version-scoped so a new profile revision cannot reset an existing active version.

### Policy and approvals
- Typed permission, action and approval contracts.
- Deny-by-default pure policy evaluator: exact actor/scope/action/tool/environment matching, risk ceilings, explicit deny precedence, budget/emergency-stop gates and Class D/E approval.
- Exact-payload, operation/requester/policy-version-bound approvals and digest-bound founder confirmation.
- SQLite immutable permission grant versions, append-only revocation events, immutable approval requests and append-only approval decisions/revocations.
- Grant issuance/revocation and approval decisions bind to actor identity; new grant versions supersede prior active versions.

## Important implementation boundary

The domain and persistence foundations above are **internal modules**, not yet a usable end-to-end operating application.

Not yet implemented:
- Authenticated runtime principal/session model beyond the native-host launch capability.
- Runtime IPC commands for operations, procedures, skills, agents, grants and approvals.
- Founder-facing UI for operation intake, SOP management, agent profiles/skills, approval inbox, audit and reporting.
- Trusted budget/quota service and persistent emergency-stop control.
- Tool broker integrated with policy re-evaluation immediately before side effects.
- Durable workflow definitions, dependencies, scheduling, leases, checkpoints, retries and recovery.
- Transactional audit/outbox integration across every domain mutation.
- Agent harness, model gateway, specialist execution, experience capture and learning/evaluation engine.
- Organization/venture administration, backups/restore, packaged sidecar and installer.
- Rust process integration tests, full Linux build and founder Zorin OS acceptance.

No agent/model side-effect execution should be enabled until principal identity, policy, budgets, emergency stop, tool broker and audit are integrated and tested together.

## Verification status

- PR #15 is merged as `d44e3bb5bb1ab6a94a13506064ae9433f90c525f`.
- The Actions run inspected for that merge, `47466845364`, completed with failure for both `desktop` and `runtime`; the returned jobs contained no executed steps or logs. This does not prove a source failure, and it does not prove the tests pass. CI remains **unverified**.
- No local Node/pnpm/Rust build, typecheck or test suite was executed during this work.
- Tests have been added for the domain and SQLite stores, but execution on a functioning runner or the founder's Linux machine remains required.
- The Phase 0 runtime launch cleanup and IPC framing changes have not yet been compiled/exercised locally.
- Earlier CI runs also failed before meaningful job execution. Re-check current Actions availability before attributing failures to code.

## Next implementation sequence

1. **Verify the baseline:** restore functioning CI or run Node 24, pnpm 10.12.1 and Rust checks on Zorin OS; fix all real failures and commit lockfiles after dependency resolution.
2. **Establish trusted runtime identity:** derive principal and organization/venture scope from the authenticated native-host session, not payload claims.
3. **Expose narrow runtime APIs:** operation intake/classification/read/list/history/transition; procedure, skill and agent registry administration; grant and approval workflows. Validate every command and scope at the runtime boundary.
4. **Complete control plane:** trusted budget/quota provider, persistent emergency stop, policy decision audit and transactional outbox. Fail closed when policy dependencies are unavailable.
5. **Workflow orchestration:** versioned workflow definitions, dependency graph, execution leases, checkpoints, retries, idempotent side-effect intents, exception/recovery paths and independent QA evidence.
6. **Founder command centre:** operation queue, SOP/skill/agent registries, approval inbox, audit trail, budgets, diagnostics and recovery.
7. **Only after these gates:** tool broker, sandboxed agent harness, model gateway, experience capture and controlled learning.
8. Select the first pilot venture/workflow when the foundation is reliable; do not assume which venture it will be.

## Session handoff rule

At the end of each session, update this file, add a dated session log, update CHANGELOG.md for meaningful repository changes, record exact branches/PRs/commits, and state only tests that actually ran.

## Budget ledger and emergency controls — pending PR

Branch `feat/budget-emergency-controls-v2` adds versioned budgets across organization, venture, workflow, agent-run and model-call scopes; atomic reservations against all applicable limits; settlement/reconciliation and release; append-only reservation history; and founder-controlled organization/venture emergency stop/resume. Policy evaluation now reads persisted budget availability and emergency-stop state. Non-zero actions without a matching budget or with an applicable currency mismatch are denied. Budget revisions preserve scope, period and currency; new periods require new IDs.

The controls are internal and not yet connected to a tool broker or UI. A future tool broker must reserve before side effects and settle/release afterward. Tests were added but not run locally.

- PR #18, budget ledger and emergency controls, was merged as `db9c036f87dbf063d6083431bdaede1e4da1f902`. Policy evaluation now reads persisted organization/venture/workflow/agent-run/model-call budget availability and emergency-stop state. PR #17 was closed as superseded after the main branch advanced; its implementation was carried into PR #18.

## Verification update — 2026-12-05

After PR #18, GitHub Actions run `47467463990` (run 133) failed immediately for both runtime and desktop jobs. The latest-attempt job summaries contained no steps, no downloadable logs and no execution evidence; a rerun failed the same way. This does not establish a source-code failure or a successful build. Local Node/pnpm/Rust verification has not been run in this environment. Treat all newly added tests as authored but unexecuted until a runner or founder-machine run produces actual test output.
