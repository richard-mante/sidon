# SIDON Governed Execution Broker — Architecture Specification

**Status:** Proposed target architecture; requires review and validation  
**Date:** 2026-12-12  
**Related:** [Domain reconciliation](../discovery/domain-reconciliation.md), [Canonical domain model](../discovery/canonical-domain-model.md), [Policy engine](policy-engine.md), [UF-02 goal-to-verified-execution](../diagrams/drawio/UF-02-goal-to-verified-execution.drawio), [SEC-01 execution broker](../diagrams/drawio/SEC-01-governed-execution-broker.drawio)

> This specification describes the target enforcement boundary. It is not a claim that the broker, durable agent-run executor, cloud worker or public multi-tenant authorization system already exists.

## 1. Decision summary

All consequential SIDON actions must pass through one governed execution boundary. Models, prompts, agent profiles, procedures, user interfaces and tool adapters may propose work, but none of them can grant themselves authority or bypass policy.

The broker is responsible for:
1. Authenticating the calling principal and resolving the active workspace and resource scope.
2. Resolving the exact, typed action and immutable payload digest.
3. Checking the actor's current authority, resource access, action grants, risk ceiling and environment.
4. Requiring and validating a current human approval where applicable.
5. Reserving applicable budget before a billable or spend-bearing side effect.
6. Recording a durable invocation intent before dispatch.
7. Rechecking revocation, approval, emergency-stop and relevant policy state immediately before dispatch.
8. Invoking an allowlisted adapter with an idempotency key and bounded credentials.
9. Recording the provider response, verified outcome and budget settlement.
10. Returning evidence-backed status and notifying the requesting user.

**Default is deny.** If identity, scope, policy, approval, budget, provider state or audit persistence cannot be established, the broker does not dispatch a new side effect.

## 2. Scope and non-goals

### In scope
- Agent-initiated and user-initiated tool calls.
- Repository, file, browser, messaging, calendar, CRM, deployment, payment and business-system adapters.
- Local device tools and cloud-hosted tools.
- Read-only calls as well as mutating calls, with different risk and data-access controls.
- Long-running actions, retries, cancellation, approval waits and recovery.
- Human approvals, budget reservations, emergency stops, audit and user notifications.

### Not a goal
- Giving an LLM direct access to provider credentials or unrestricted network access.
- Treating a model's assertion, screenshot, redirect URL or tool response text as proof that a payment or other real-world action succeeded.
- Automatically retrying a non-idempotent side effect when provider outcome is unknown.
- Making a user-facing "agent permission" or skill installation equivalent to a security grant.
- Replacing the existing policy evaluator or rewriting the current stores before their contracts are mapped.

## 3. Logical components and ownership

| Component | Responsibility | Must not do |
|---|---|---|
| Request/API gateway | Authenticate session/service identity, validate protocol and apply rate limits | Decide that a model proposal is authorised |
| Workspace/resource authorizer | Resolve workspace membership, resource ownership and explicit sharing | Infer access from a model prompt or default workspace |
| Intent normalizer | Convert proposed work into a typed action with target, parameters, environment, risk and side effects | Execute tools or silently broaden the requested action |
| Policy decision service | Evaluate grants, explicit denies, risk ceilings, approval, budget and emergency controls | Trust cached approvals or user-interface state |
| Approval service | Present exact action, payload digest, scope, consequences, expiry and approver requirements; record decision | Allow self-approval or mutate an approved payload |
| Budget ledger | Atomically reserve, commit, release and reconcile spend across all applicable limits | Assume a quoted/estimated price is actual spend |
| Durable execution coordinator | Persist run/invocation lifecycle, lease, attempt, checkpoints, cancellation and recovery | Hold an in-memory-only job as the source of truth |
| Tool broker | Recheck live authority and dispatch allowlisted adapter calls | Expose raw credentials or arbitrary code execution to agents |
| Adapter sandbox | Isolate provider-specific code, credentials, network egress and resource limits | Select its own permissions or tenant scope |
| Evidence verifier | Check authoritative provider state and action-specific acceptance criteria | Treat a successful HTTP response alone as proof of business outcome |
| Audit/outbox | Persist append-only decision and invocation evidence; publish notifications reliably | Store secrets or unnecessary raw sensitive payloads |
| User notification service | Report proposed, waiting, running, completed, failed and needs-attention states | Send unsolicited messages without channel consent and policy |

## 4. Canonical action envelope

Every invocation must be represented by a validated, versioned action envelope. The exact schema is a follow-up contract task; at minimum it must contain:

- `actionId`, `operationId`, optional `taskId`, `assignmentId`, `agentRunId`, `workflowRunId`.
- `workspaceId`, resource references and a resolved tenant scope.
- `actor`: principal ID, actor type, authenticated session/service identity and delegation chain.
- `actionType`, `toolRef`, adapter name/version and requested operation.
- `target`, typed parameters, environment and declared expected side effects.
- Canonical payload serialization version and SHA-256 digest.
- Risk class, action class, data classification and estimated cost/currency.
- Policy version, requested time, expiry/deadline and idempotency key.
- Required acceptance criteria and verification strategy.
- Provenance: user request, model proposal, source evidence and authorising instruction references.

The digest must cover all security-relevant fields, including target, scope, action, parameters, environment, declared side effects and policy-relevant constraints. Canonical serialization must be deterministic, versioned and tested against ambiguous JSON, Unicode, numeric and omitted/null values. A changed payload is a new action and requires a new decision/approval.

## 5. Enforcement sequence

1. **Authenticate:** resolve a human, agent, integration or system principal from trusted credentials. Reject caller-supplied actor IDs that do not match the authenticated principal.
2. **Resolve scope:** derive workspace membership and resource access server-side. Do not trust client-selected tenant IDs without checking membership and resource grants.
3. **Validate proposal:** parse a strict action schema; reject unknown tools, fields, environments, targets and unsupported action types.
4. **Normalize and digest:** canonicalize the exact payload and calculate the digest in trusted code.
5. **Classify:** determine action class, risk, data sensitivity, expected external effects and whether step-up or approval is mandatory. The model may suggest classification but cannot lower trusted classification.
6. **Evaluate access and grants:** check active membership, explicit resource sharing, actor/tool/action/environment grant, risk ceiling, expiry and explicit denies. Deny overrides allow.
7. **Approval:** require independent human approval for consequential actions and grant-specific approval requirements. Bind approval to operation, workspace/scope, actor, action, target, policy version, payload digest, expiry and expected effects. Enforce separation of duties.
8. **Reserve budget:** atomically reserve against every applicable budget before a cost-bearing side effect. No reservation means no dispatch. Define explicit zero-cost treatment.
9. **Persist invocation intent:** transactionally persist the action, decision evidence, approval reference, reservation group and outbox event before external dispatch.
10. **Final live check:** immediately before dispatch, revalidate session/delegation, membership, grant revocation, approval state/expiry, emergency stop, budget reservation and action digest.
11. **Dispatch:** invoke only the allowlisted adapter with scoped, short-lived credentials and a stable idempotency key. Enforce timeout, egress allowlist, request/response limits and concurrency controls.
12. **Record result:** persist provider request ID, status, timestamps, sanitized response reference and any uncertainty. Never expose secrets in logs.
13. **Verify:** use authoritative provider state or independent evidence to evaluate the declared acceptance criteria. Payment confirmation requires provider-side verification/webhook reconciliation; a browser redirect or model statement is insufficient.
14. **Settle and notify:** commit actual cost or release unused reservation; append audit outcome; update operation/run state; notify the user using consented channels.

No component may skip a step by calling an adapter directly. Internal provider inference is not automatically a user-authorised external side effect, but it still requires data classification, provider policy, secret isolation, cost controls and tenant-safe logging.

## 6. Action classes and approval policy

Retain the existing policy vocabulary as a starting point, but validate the mapping against real user journeys before freezing it.

| Class | Example | Default treatment |
|---|---|---|
| A — Read | Read an authorised file, list own calendar events | Allow only with scoped read grant; apply data minimisation |
| B — Reversible write | Create a draft, update an internal task, create a non-public branch | Narrow grant; log result; undo path where possible |
| C — External communication / consequential change | Send an approved customer message, publish content, change access, schedule a customer visit | Explicit user policy; approval based on audience, scope and reversibility |
| D — High-impact external action | Production deployment, customer broadcast, create/submit a binding order | Independent human approval bound to exact payload; live re-check |
| E — Security, governance or high-risk financial control | Issue/revoke grants, alter security settings, move funds, change payout/bank details | Human administrator only; step-up authentication; independent approval or dual control where applicable |

The final class mapping must be action-specific and documented in an action catalogue. Class alone is insufficient: data sensitivity, target audience, value, reversibility, provider capability and jurisdiction also matter. A broad autonomy mode never overrides an action-level restriction.

## 7. Durable lifecycle and state model

The proposed transitions are also captured in the editable [DM-02 execution lifecycle diagram](../diagrams/drawio/DM-02-execution-lifecycle.drawio).

The action/invocation lifecycle must distinguish proposal, authorisation and execution:

`proposed → validated → awaiting_approval → authorised → queued → dispatching → provider_pending → verifying → succeeded`

Terminal or alternate states include `denied`, `expired`, `cancelled`, `failed`, `unknown_outcome`, `partially_succeeded`, `needs_attention` and `compensated`.

Rules:
- Approval is not execution. An approved action may still be blocked by a later revocation, emergency stop or expired budget.
- Each dispatch attempt is separately persisted with lease owner, lease expiry, attempt number, idempotency key and timestamps.
- Worker lease expiry allows recovery, not blind re-execution.
- A timeout after request dispatch is an unknown outcome until the adapter queries provider state or safely reconciles it.
- Retry only when the provider supports a stable idempotency contract or a reconciliation step proves the prior attempt did not take effect.
- Cancellation prevents future steps and new dispatches; it cannot promise reversal of an already accepted external action.
- Compensation is a new governed action with its own authority and audit record, not deletion of the original event.
- Partial success must be represented explicitly; do not report a multi-step goal as complete if required acceptance criteria remain unmet.

## 8. Transaction, outbox and concurrency requirements

Use a transactional outbox to prevent a committed action intent from being lost between database commit and queue publication. The action, policy-decision reference, approval reference, budget reservation and outbox event must be committed atomically where they share a database.

The broker must enforce:
- Unique idempotency scope, such as workspace + adapter + action key.
- Unique provider idempotency key per logical side effect.
- Optimistic version checks for state transitions.
- Single active lease per invocation, with fencing token or monotonic lease generation.
- Atomic budget reservation across all matching limits.
- Append-only state and decision history.
- Bounded retries with exponential backoff and jitter, respecting provider retry guidance.
- Dead-letter/needs-attention handling and operator replay with explicit audit.
- Outbox delivery deduplication and consumer idempotency.

Do not hold a SQLite transaction open during network calls. The local runtime may use SQLite for its own durable queue, but public cloud execution requires a concurrency-safe shared store and durable coordinator; technology selection remains open.

## 9. Tenant isolation and data security

- Resolve tenant context from authenticated membership, never from model output.
- Include workspace and resource scope on action, approval, reservation, execution, audit, outbox, retrieval and provider-reference records.
- Enforce tenant scope in repository/data access APIs and database constraints; add adversarial cross-tenant tests. Database row-level security may be an additional cloud defence, not the only defence.
- Keep adapter credentials in a secret broker; agents receive opaque capability handles, not secret values.
- Bind credentials to workspace, integration, adapter, permitted scopes and expiry. Rotate and revoke without redeploying workers.
- Use separate network egress policies per adapter; block arbitrary metadata endpoints and private network ranges unless explicitly required.
- Sanitize prompts, tool results and logs against instruction injection and secret exfiltration. Treat external content as untrusted data, never executable policy.
- Encrypt sensitive data in transit and at rest; define retention, deletion, export and regional processing policy.
- Keep support/operator access tenant-scoped, time-bound, approved and audited.
- Record minimal evidence references and digests rather than copying sensitive payloads into audit logs.

## 10. Failure and recovery behaviour

| Failure | Required behaviour |
|---|---|
| Authentication/session revoked | Reject new action; stop future dispatches for affected principal |
| Membership or resource grant revoked | Deny new and not-yet-dispatched actions; record revocation reason |
| Policy service/database unavailable | Fail closed for new side effects |
| Approval missing, expired, mismatched or revoked | Do not dispatch; return to approval/denied state |
| Emergency stop activated | Stop all not-yet-dispatched actions in affected scope; active calls are reconciled and escalated |
| Budget cannot reserve | Do not dispatch; explain limit and required human action |
| Queue/outbox unavailable | Keep durable intent pending; do not claim execution started |
| Provider timeout before known acceptance | Reconcile by idempotency key/provider lookup; mark unknown outcome meanwhile |
| Provider accepted but verification unavailable | Mark provider_pending or needs_attention; do not claim business completion |
| Worker crash/lease expiry | Recover from persisted state and provider reconciliation; no blind duplicate side effect |
| Audit persistence fails | Do not initiate new external side effect |
| Notification provider fails | Keep notification in outbox and retry independently; do not roll back verified business outcome |

## 11. Observability and audit

Every action should be traceable across request, operation, plan/task, assignment, agent run, invocation, adapter call, provider event, verification and notification.

Record:
- Stable IDs and correlation/trace IDs.
- Authenticated actor and delegation chain.
- Workspace and resource scope.
- Action type, tool/adapter version, environment and risk classification.
- Payload digest and schema/canonicalization version.
- Policy version, decision, matched grant, approval and budget reservation references.
- Dispatch attempts, idempotency key hash/reference, provider request ID and timestamps.
- Verification source, evidence reference/digest and acceptance result.
- Budget settlement and sanitized error classification.
- Human override, revocation, cancellation and operator replay events.

Metrics include denied actions by reason, approval wait time, duplicate suppression, unknown outcomes, provider latency/error rate, retry rate, budget reservation/settlement variance, recovery age, tenant-isolation violations and notification delivery. Logs and traces must be tenant-safe and redact secrets, tokens, full payment details and unnecessary personal data.

## 12. Required test strategy and acceptance criteria

### Unit tests
- Canonical digest is stable and changes for every security-relevant field.
- Explicit deny overrides allow; expired/revoked grants fail closed.
- Approval mismatch on actor, scope, operation, target, action, policy version or payload denies.
- Requester cannot approve own action; separation-of-duties constraints hold.
- Expired, revoked or stale approval cannot be reused.
- Budget reservation is atomic across overlapping limits and concurrent requests.
- Emergency stop blocks new dispatch at all applicable scopes.
- Class and risk escalation cannot be lowered by model output.

### Integration tests
- Every adapter is reachable only through broker entry points.
- Revoke membership/grant/approval after queueing but before dispatch; dispatch is denied.
- Activate emergency stop after approval but before dispatch; dispatch is denied.
- Duplicate queue delivery and worker restart do not duplicate a provider side effect.
- Timeout after provider acceptance reconciles to one final outcome.
- Audit/outbox transaction survives crash at every boundary.
- Cross-tenant IDs, file refs, provider refs and approval IDs cannot be used to access or mutate another workspace.
- Credentials never appear in model context, tool results, logs or audit payloads.
- Payment webhooks are signature-verified, idempotent and reconciled to provider transaction state.

### Runtime and operational acceptance
- A complete trace exists from user intent through verified outcome.
- No adapter can be called by an agent or UI outside the broker.
- Revocation and emergency stop take effect before any subsequent dispatch.
- Unknown provider outcome is never reported as success.
- Each external side effect is idempotent or has a documented reconciliation strategy.
- All side effects have durable intent, decision evidence and final outcome records.
- Tenant isolation tests cover database, object storage, queues, search, logs, model context and tool execution.
- Incident operators can pause, revoke, inspect and safely resume work with a full audit trail.

## 13. Current implementation mapping and gap

| Existing source foundation | Reuse | Missing or unverified |
|---|---|---|
| `policy-store.ts` and domain policy evaluator | Grant matching, deny precedence, risk ceiling, approval matching, expiry, exact-payload digest | No general runtime route/broker call observed in inspected router; workspace-aware scope migration |
| `control-store.ts` | Versioned budgets, reservation/settlement/release, emergency-stop event history | Broker-level atomic reservation + dispatch protocol, concurrency and recovery validation |
| Procedure publication workflow | Strong example of immutable digest, independent review, expiry and separation of duties | Generalise safe patterns to other consequential actions without treating procedure publication as the universal approval implementation |
| Operations store | User-facing operation lifecycle, transitions and acceptance criteria | Durable invocation/agent-run model, verification evidence integration |
| Agent assignment store and run contracts | Assignment proposals and lifecycle vocabulary | Runtime run persistence, leases, attempts, checkpoints, worker and recovery |
| Local runtime router | Authenticated local IPC boundary and scope checks | Public multi-tenant API, workspace roles, broker routes and service identities |
| Model gateway and provider adapters | Provider-neutral inference boundary | Separate model inference governance from user-authorised tool execution; brokered secrets and egress |

**Implementation rule:** do not add ad-hoc policy checks to individual UI actions or provider routes. Implement and test the broker as the single enforcement boundary, then migrate every side-effect adapter behind it. Keep this work behind disabled-by-default execution until the complete end-to-end controls pass acceptance.

## 14. Open decisions

1. Which durable execution engine and queue topology satisfy local-first and always-on cloud requirements?
2. Which database is authoritative for public workspace policy, invocation state, outbox and budget reservations?
3. What is the exact action-class catalogue and who can authorise each class in personal and organisation workspaces?
4. Which actions require dual control rather than one independent approver?
5. What are the provider idempotency and reconciliation contracts for each adapter?
6. How are local device actions delegated when a device is offline or unavailable?
7. What are budget currencies, conversion rules, quota semantics and hard/soft limits?
8. What retention and evidence requirements apply to different jurisdictions and industries?

No cloud orchestration engine, database or agent framework is selected by this document.
