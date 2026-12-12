# Policy Decision and Approval Engine

## Purpose
The policy engine is the enforcement authority outside the model. A model, agent, renderer or tool result cannot declare an action permitted. Every side-effecting tool call must be evaluated immediately before execution by the runtime/tool broker.

## Permission grants
A grant is an immutable, versioned record scoped to:
- Organization, venture and optional project.
- Exact subject type and subject ID (founder, agent or system).
- Exact action types and tool references.
- Maximum risk class and permitted environments.
- Issue/expiry time and issuer.

No wildcard action/tool grants are supported in the initial contract. Missing grant means deny. An explicit deny matching the actor/scope/action/tool/environment overrides all matching allow grants. A new version supersedes previous active versions; revocation is an append-only event.

Skills, roles and procedures do not create grants. A tool reference in an agent profile is not permission to invoke it.

## Action decision sequence
1. Validate the typed request and authenticated actor identity.
2. Check emergency stop and applicable budget/quota.
3. Restrict Class E security/governance actions to human founders.
4. Find active grants matching exact actor, organization/venture/project, action, tool and environment.
5. Apply explicit deny before allow; verify risk is within the grant ceiling.
6. Require human approval for Class D/E and any grant marked requiresApproval.
7. Verify approval binds the same operation, scope, action type, policy version and exact payload digest, is unexpired and not denied/revoked.
8. Return allow only when every required condition is satisfied.

An allow decision is not execution. The tool broker must re-evaluate immediately before the side effect and record the decision and result.

## Approval lifecycle
Approval request is immutable and records:
- Operation and organization/venture/project scope.
- Requester, action type, target and expected side effects.
- Exact payload SHA-256 digest.
- Estimated cost/currency, policy version and expiry.

Lifecycle is pending → approved/denied/revoked; expiry is derived from time and cannot extend the request. A requester cannot approve their own consequential action. Only an authenticated founder identity can issue/decide/revoke grants and approvals in the current private installation. An approved request can be revoked before execution.

Any change to payload, target, scope, action type or policy version requires a new approval. An approval is not a reusable permission grant.

## Founder-initiated consequential action
A founder may confirm a consequential action directly, but the confirmation digest must equal the exact payload digest evaluated by policy. This represents explicit human confirmation of that exact action, not a general permission.

## Budgets and emergency stop
Budget availability and emergency-stop state are now backed by trusted SQLite control records. Budget limits are versioned and scoped; spend is reserved before side effects and committed/released with append-only events. Organization and venture emergency stops are append-only controls that remain effective independently of model health. The model cannot set these values.

Numeric limits remain open founder decisions and must be configurable at organization, venture, workflow, agent-run and model-call levels.

## Persistence and audit
Permission grant versions and approval requests are immutable. Grant and approval lifecycle histories are append-only. Store decision outcome, matched grant, approval reference, actor, policy version, operation, timestamp and result. Never log secrets or unnecessary sensitive payloads.

## Current implementation boundary
The pure evaluator, SQLite grant/approval persistence, budget ledger and emergency controls are implemented as internal runtime modules. There is still no public IPC route, tool broker integration or UI. Until the tool broker enforces policy and reserves budgets immediately before side effects, no agent tool execution is enabled by this policy slice.

Budget limit revisions keep the same scope and time window. Create a new budget ID for a new period; create a higher version of the same ID only to revise the amount/metadata for that same period. Existing reservations continue to count against revised limits. Before any paid side effect, the tool broker must reserve against all applicable budgets atomically, then commit actual spend or release the unused reservation.


## Governed execution broker architecture

The target broker, durable invocation lifecycle, transactional outbox, adapter isolation, final live authorization check, verification, recovery and acceptance criteria are specified in [execution-broker-architecture.md](execution-broker-architecture.md). The corresponding logical component diagram is [SEC-01](../diagrams/drawio/SEC-01-governed-execution-broker.drawio).

The current evaluator and stores are reusable primitives, not a complete execution security boundary. In particular, the inspected runtime router does not call the stored evaluator for general tool invocation and does not expose a general-purpose broker route. Keep all external side effects disabled until every adapter is routed through the broker and the acceptance tests pass.
