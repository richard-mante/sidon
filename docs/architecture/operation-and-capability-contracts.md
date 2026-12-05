# Operation and Agent Capability Domain Contracts

**Status:** First TypeScript/Zod contract slice; not yet persisted or enforced by the runtime.

## Purpose
Establish typed, validated boundaries for operation intake/records/transitions/approvals/evidence and agent capability/skill definitions before implementing repositories and orchestration.

## Modules
- `packages/contracts/src/operations.ts`: risk, priority, state, intake, scope, procedure reference, acceptance criteria, operation record, transition, approval and evidence-reference schemas.
- `packages/contracts/src/agent-capabilities.ts`: agent/skill lifecycle, skill definition, agent skill assignment, agent capability profile and evaluation result schemas.
- `packages/contracts/src/index.ts`: shared exports.

## Important semantics
- Every operation is organization- and venture-scoped.
- A durable operation pins a procedure version and has explicit acceptance criteria.
- Transitions carry expected record version, prior/target state, actor, reason and timestamp; the domain service must validate allowed transitions. Schema validation alone does not enforce the transition graph.
- Approval binds a specific action type to a SHA-256 payload digest and expiry. The policy service must re-check authorization and digest immediately before side effects.
- Evidence is referenced with provenance and optional content digest.
- Agent profiles list skills, knowledge collections, procedure references, tool references and permission-grant references separately.
- A skill definition has input/output contracts, restrictions, dependencies, provenance and evaluation suite. It does not grant tool permissions.

## Not implemented by this slice
No SQLite tables/migrations, operation repository, transition command handler, policy decision point, approval UI, SOP registry, skill registry, evaluator, learning engine or agent execution is implemented here. These contracts are the first domain boundary, not an operational workflow engine.

## Verification
Runtime tests include schema-level positive and negative cases. Run the repository's standard Node 24/pnpm test and typecheck commands on a functioning CI runner or the founder's Linux machine. No successful execution is claimed by this change.

## Operation transition domain service

The new `@sidon/domain` package contains a pure operation state-transition evaluator. It checks optimistic record version, source-state consistency, legal transition edges and mandatory guards before ready/running/completed/partially-completed states. The evaluator has no database, IPC, model or UI dependency.

This function is a domain rule, not the full authorization service. Callers must obtain guard facts from trusted policy, budget, execution-lease and verification services; never accept these booleans directly from an agent or renderer. Persistence must apply the check and record the transition atomically using the expected version.

The root test command now includes the domain test suite before runtime integration tests. Actual execution remains pending a functioning CI runner or founder-machine test.

## Durable operation repository

The runtime now initializes SQLite tables for operations, transitions and operation events. The repository supports idempotent intake, classification with a pinned procedure and acceptance criteria, scoped listing, retrieval and validated state transitions. Transition and event history is append-only at the SQLite layer. Operation updates use optimistic version checks and run with transition/event insertion inside one database transaction.

This remains an internal repository module: no operation IPC endpoints or desktop UI are exposed yet. Transition guard facts are trusted inputs to the internal service and must be supplied only by policy, budget, lease and verification components. The initial scope query filters by organization and venture; authorization enforcement at every call boundary is still required before broader exposure.

## Skill and agent lifecycle enforcement

The domain package now includes pure lifecycle evaluators for skill publication and agent activation. Skill promotion checks evaluation, independent review, provenance, dependency compatibility and human approval for advanced skills. Agent activation requires both a passing evaluation and explicit authorization. Deprecated skills and retired agents are terminal states.

These evaluators do not persist registry state and do not replace a trusted authorization service. The registry must call them transactionally and record the actor, evidence, version and decision. Runtime callers must not provide self-asserted evaluation or approval booleans.

## Persistent skill and agent registries

Runtime startup now initializes tables for immutable skill versions, append-only skill lifecycle events, evaluation records, immutable agent profile versions, normalized skill assignments and append-only agent lifecycle events. The registry validates skill definitions/evaluation results and suite compatibility, prevents skill-version overwrite, derives lifecycle from event history, requires a recorded passing evaluation before evaluation/approval, separates author from evaluator and approver, and only permits profiles to reference published/monitored skill versions.

Agent activation still depends on trusted evaluation and authorization guard facts. These facts are accepted only by internal registry methods at this stage; they are not exposed over IPC. The registry has no UI, no automatic skill generation and no learning engine. Cross-venture knowledge remains governed by the profile's scoped knowledge references and future authorization checks.

Agent profile lifecycle events are keyed by both agent ID and profile version. Publishing a new proposed profile version therefore does not reset or rewrite the lifecycle of an already active profile version. The profile creator is recorded, skill versions and assignments are immutable, and evaluation/review cannot be performed by the skill author.

## Versioned procedure registry

The runtime now has an organization-scoped Procedure Registry. Procedure versions are immutable; review records and lifecycle events are append-only. Procedure authors cannot review or approve their own version, reviewers cannot also perform the approval transition, high/critical procedures require a passing security review, and publication requires explicit human approval. Revisions require a new version rather than editing a reviewed/approved version in place.

Operation classification now verifies that its pinned procedure version belongs to the operation's organization, is published/monitored, covers the selected risk class and contributes all mandatory acceptance criteria. This connects operation records to approved SOPs rather than accepting arbitrary procedure identifiers.

## Policy decision and approval persistence

The runtime now initializes a deny-by-default policy evaluator and SQLite persistence for immutable permission grant versions, append-only grant revocations, immutable approval requests and append-only approval decisions/revocations. Grants are exact-scope/action/tool/environment records with risk ceilings. Explicit denies override allows. New grant versions supersede earlier active versions. Class D/E actions and grants marked approval-required need an exact operation/scope/action/policy/payload approval; requesters cannot approve their own consequential action. Founder-initiated actions can use a digest-bound direct confirmation.

This is still an internal policy module, not a connected tool broker. No agent side-effect execution is enabled by this slice. Budget and emergency-stop values must come from trusted runtime services; the UI/model cannot supply them. Runtime IPC and UI are not yet exposed.

## Deny-by-default policy and approval services

Policy contracts now define permission grants, action requests, approval requests and decisions. The pure evaluator matches exact authenticated subject, organization/venture/project, action, tool and environment; checks risk ceilings; applies explicit denies before allows; and gates consequential actions on exact-payload, operation, requester and policy-version approvals. Founder-initiated consequential actions require a digest-bound confirmation.

The runtime persists immutable grant versions, append-only grant issue/revocation events, immutable approval requests and append-only approval decisions/revocations. New grant versions supersede prior active versions. Only authenticated founder actors may issue/revoke grants or decide/revoke approvals. This module is not yet connected to a tool broker, budget service, emergency stop, IPC or UI.

## Budget ledger and emergency controls

The runtime now stores immutable organization/venture/workflow/agent-run/model-call budget limits, immutable reservation records and append-only reservation events. A reservation checks every applicable active limit atomically; settlement commits actual spend and release frees unused reserved capacity. No default monetary limits are invented: a non-zero action with no matching configured budget is denied. Organization-wide limits can apply across all ventures.

Emergency stop/resume events are append-only and may be organization-wide or venture-specific. Policy evaluation now reads the persisted budget availability and emergency-stop state rather than trusting model/renderer booleans. These controls are initialized at runtime startup. A future tool broker must reserve budget before side effects and settle/release afterward.

Budget limit versions preserve their scope and period; a new period uses a new budget ID. Existing reservations remain charged against revisions of the same period. The policy evaluator's budget check is a preflight only; the future tool broker must atomically reserve against every applicable limit before the side effect, then settle actual spend or release unused capacity.
