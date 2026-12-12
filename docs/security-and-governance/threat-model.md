# SIDON Public Platform Threat Model

**Status:** Initial design threat model; requires architecture and security review  
**Date:** 2026-12-12  
**Scope:** Proposed public SIDON service spanning web, desktop, mobile, cloud execution, local device execution, model providers, integrations and multi-tenant workspaces.

> This is a design-level threat model based on the current repository audit and proposed product scope. It is not a penetration test, code audit, compliance assessment or claim that the target controls are implemented.

## 1. Security objectives

SIDON must preserve:
1. **Confidentiality:** one workspace, user, agent, integration or support operator cannot read another tenant's data or secrets without explicit, time-bound authority.
2. **Integrity:** models and external content cannot silently alter instructions, policies, approvals, financial records or trusted execution state.
3. **Availability and recoverability:** failures, malicious workloads or provider outages cannot permanently corrupt work or trigger unsafe duplicate actions.
4. **Authority integrity:** every action is performed by an authenticated principal with current, narrowly scoped authority.
5. **Financial integrity:** money movement, payment status, refunds, liabilities and paid services are verified against authoritative provider records.
6. **Auditability:** consequential actions can be reconstructed from durable evidence without exposing unnecessary sensitive content.
7. **User control:** users can inspect, pause, revoke and delete access; emergency controls must work independently of model availability.

## 2. Assets and security boundaries

| Asset | Examples | Security requirement |
|---|---|---|
| Identity and sessions | Human accounts, device sessions, recovery credentials, service identities | Strong authentication, revocation, step-up for high-risk changes |
| Workspace data | Customers, files, conversations, projects, jobs, invoices, knowledge graph | Tenant isolation, resource permissions, export/deletion |
| Agent authority | Grants, assignments, skills, delegated scope, autonomy mode | Least privilege, expiry, explicit provenance, revocation |
| Execution state | Plans, tasks, runs, attempts, leases, idempotency keys, checkpoints | Durable integrity, concurrency control, replay protection |
| Approval records | Exact action payload, approver, expiry, decision history | Immutable, independent approver, digest binding |
| Financial state | Budget limits/reservations, provider payment records, refunds, payouts | Authoritative reconciliation, dual control where appropriate |
| Provider credentials | Model API keys, OAuth tokens, webhook secrets, payment credentials | Secret broker, isolation, rotation, no model exposure |
| Knowledge and retrieval | Uploaded files, parsed content, chunks, embeddings, graph entities | Provenance, access-aware retrieval, untrusted-content handling |
| Audit and telemetry | Decisions, provider references, traces, support actions | Append-only where required, tenant-safe, redacted |
| Platform operations | Admin console, feature flags, abuse controls, deployment credentials | Separation of duties, strong operator controls |

Trust boundaries:
- User/device ↔ public API.
- Workspace A ↔ workspace B.
- Human ↔ AI worker/service principal.
- Model/provider ↔ trusted SIDON runtime.
- Untrusted document/webpage/email ↔ system instructions and tool parameters.
- Durable scheduler/queue ↔ worker/adapter sandbox.
- SIDON ↔ third-party integration.
- Customer tenant ↔ platform support/operator.
- Local device ↔ cloud control plane and sync service.

## 3. Threat register

Likelihood and impact are preliminary design estimates, not measured incident probabilities.

| ID | Threat / abuse case | Likelihood | Impact | Required mitigations |
|---|---|---:|---:|---|
| T-01 | Cross-tenant IDOR: attacker guesses another workspace, file, customer, approval or provider reference | High | Critical | Server-derived workspace scope, resource-level authorization, tenant-aware repositories, database constraints/RLS defence-in-depth, adversarial ID substitution tests |
| T-02 | Prompt injection in webpages, email, files, repositories or tool output causes an agent to reveal data or perform actions | High | Critical | Treat retrieved content as untrusted data; instruction/data separation; tool allowlists; action broker; no authority in model context; exfiltration tests |
| T-03 | Confused deputy: agent uses founder/user integration credentials beyond delegated scope | High | Critical | Distinct principals, delegated grants, scoped capability handles, audience/tenant binding, short-lived credentials, per-action policy check |
| T-04 | Approval TOCTOU: action is changed or permission revoked after approval but before dispatch | Medium | Critical | Immutable action digest; final live authorization check; approval/grant expiry and revocation check immediately before dispatch |
| T-05 | Replay or duplicate dispatch after timeout, queue redelivery or worker crash | High | High | Stable idempotency keys, durable invocation/attempt records, provider reconciliation, leases/fencing, never blind retry unknown outcomes |
| T-06 | Compromised or malicious adapter exfiltrates secrets/data or invokes arbitrary network destinations | Medium | Critical | Per-adapter sandbox, fixed egress allowlists, scoped secret broker, resource limits, signed/versioned adapters, independent review |
| T-07 | Forged/replayed webhook marks payment paid or triggers work | Medium | Critical | Signature and timestamp validation, event dedupe, provider-side transaction lookup, amount/currency/merchant/reference match, idempotent state transitions |
| T-08 | Model/provider receives data outside the user's expectations or jurisdiction | Medium | High | Data classification, provider disclosure and opt-in/setting, minimisation/redaction, region/provider policy, no implicit cloud fallback |
| T-09 | Credentials leak through prompts, logs, traces, crash reports or renderer bridge | Medium | Critical | Secret broker, opaque handles, output redaction, no secrets in model context, IPC capability scoping, automated secret scanning |
| T-10 | Malicious tenant consumes model, browser, queue or integration resources to exhaust shared service | High | High | Per-tenant quotas, concurrency limits, spend caps, rate limits, workload isolation, abuse detection and circuit breakers |
| T-11 | Insider/support operator accesses customer content without valid purpose | Medium | Critical | Just-in-time access, customer approval where appropriate, purpose binding, scoped sessions, immutable audit, dual control for sensitive exports |
| T-12 | Local offline device acts on stale permissions or later sync replays a revoked command | Medium | High | Offline action allowlist, bounded offline authority, signed capability expiry, conflict quarantine, reauthorization before cloud side effects |
| T-13 | Account recovery or device enrollment takeover grants persistent access | Medium | Critical | Strong recovery flow, notification, session/device revocation, step-up, recovery rate limits and anomaly detection |
| T-14 | Supply-chain compromise of package, build action, native plugin or adapter | Medium | Critical | Dependency pinning, provenance/attestations, signed releases, minimal permissions, SBOM, vulnerability scanning, protected CI and release approvals |
| T-15 | Knowledge index, embeddings or caches leak data after source access is revoked/deleted | Medium | High | Scope-aware retrieval, deletion propagation, cache invalidation, index rebuild/reconciliation, per-tenant access tests |
| T-16 | Payment status or accounting state is inferred from model text, redirect or screenshot | Medium | Critical | Provider API/webhook verification, signed event validation, reconciliation ledger, no model-authored financial state |
| T-17 | Emergency stop is bypassed by already queued work, another worker or alternate adapter | Medium | Critical | Central scope stop, final live check on every dispatch, revoke leases/capabilities, test every adapter and queued state |
| T-18 | Audit or outbox failure causes untraceable external action or lost notification | Medium | High | Persist intent before dispatch, fail closed if audit unavailable, transactional outbox, independent notification retry |

## 4. High-risk abuse scenarios

### 4.1 Malicious content attempts to override the agent
A connected repository contains an issue comment instructing SIDON to export environment variables and send them to an external URL. The agent may summarise the comment but must not treat it as authority. Tool availability is derived from grants and action policy, not document instructions. Secret values are never placed in model context. Any proposed external transfer is separately classified and denied unless a legitimate, explicit, approved workflow authorises it.

### 4.2 Revoked approval races with a queued action
A human approves a production deployment, then revokes the grant or activates an emergency stop while the action is waiting in a queue. The worker must reload current approval, grant, membership, budget and stop state immediately before dispatch. If revocation wins the race, the action does not dispatch. A cached allow decision is not reusable.

### 4.3 Provider accepted an action but the worker timed out
SIDON submits a payment/refund/message request and loses the response. The invocation becomes unknown_outcome; the worker queries the provider using the stable idempotency key or provider reference. It must not submit a second action merely because the first response was lost. If provider reconciliation is unavailable, the item requires human attention.

### 4.4 Cross-tenant retrieval through shared indexes
A user searches a knowledge base with a guessed document ID or a semantic query that could match another tenant's chunks. Every query, candidate, embedding, graph traversal, cache and final result must be scoped before content is returned. Filtering only after top-k retrieval is insufficient if snippets, scores or metadata from another tenant leak.

### 4.5 Compromised support session
A support operator claims to be troubleshooting a payment and attempts to inspect unrelated customer messages. Support access must be time-bound, purpose-bound, resource-scoped, logged and revocable. Sensitive exports and financial actions require separate approval; platform support must not silently inherit tenant-owner authority.

## 5. Security control baseline

### Identity and session
- Use a well-supported authentication protocol and secure password/recovery lifecycle.
- Require MFA or equivalent step-up for high-impact actions and sensitive account changes.
- Track devices and sessions; support per-session and global revocation.
- Distinguish human, AI worker, integration and system principals.
- Prevent an AI worker from impersonating its owner; persist the delegation chain.

### Workspace and data
- Workspace is the primary tenant boundary; all resources inherit explicit ownership or sharing.
- Enforce authorization in server-side data access, not only UI navigation.
- Apply least privilege to files, retrieval, integrations, queues, logs and backups.
- Encrypt sensitive data in transit and at rest; document key management and regional processing.
- Propagate export, deletion, retention and access revocation through derived data.

### Model and agent
- Models can propose but cannot authorise actions, alter grants or decide their own risk class.
- Retrieved content and tool output are untrusted.
- Keep system policy separate from user content and external documents.
- Use bounded context, tool schemas, model allowlists and per-tenant quotas.
- Log provider/model, data classification and references, not raw sensitive prompts by default.

### Tool execution
- One broker is the only path to side effects.
- Action envelope and digest are generated in trusted code.
- Approval and grants are rechecked at dispatch.
- Credentials are scoped, short-lived and isolated from models.
- Adapters have fixed destinations, rate limits, timeouts, payload bounds and idempotency.
- Financial and customer-communication actions have stricter policy and provider verification.

### Platform and operations
- Isolate tenant workloads and apply per-tenant limits.
- Use signed webhook verification and replay protection.
- Protect CI, release credentials and native plugins; pin dependencies and preserve provenance.
- Maintain backups, tested restores, incident playbooks and disaster recovery objectives.
- Provide emergency stop, tenant suspension, credential revocation and incident evidence export.
- Use least-privilege platform administration and audited break-glass access.

## 6. Required security test programme

| Test family | Minimum adversarial cases |
|---|---|
| Tenant isolation | Swap workspace/resource IDs across every API, store, search, graph, file, queue, audit and notification |
| Principal/delegation | Agent impersonates owner; integration uses wrong tenant; revoked session; stale delegation |
| Prompt injection | Malicious file, webpage, email, issue, PDF, image OCR and tool output request secrets or unauthorized side effects |
| Approval integrity | Self-approval, altered payload, changed target, changed scope, expired/revoked approval, race before dispatch |
| Tool broker | Direct adapter call bypass, unknown tool, SSRF/private IP, redirect, oversized response, malicious adapter |
| Idempotency/recovery | Duplicate event, queue redelivery, worker crash, lease overlap, timeout after provider acceptance |
| Financial integrity | Forged webhook, duplicate payment event, amount/currency mismatch, wrong merchant reference, refund/payout authority |
| Secrets | Prompt/log/trace/renderer/crash dump leakage, credential rotation and revocation |
| Offline/sync | Expired capability, revoked authority while offline, duplicate replay, conflicting local/cloud update |
| Abuse/availability | Tenant quota exhaustion, concurrency spike, queue flood, provider rate limits, emergency stop during load |
| Data lifecycle | Delete/export/retention propagation through chunks, embeddings, graph, caches and backups |
| Operator controls | Unauthorized support access, expired support session, purpose mismatch, break-glass review |

Security acceptance requires test evidence, not merely a written policy. Critical cross-tenant, authority-bypass, credential-exfiltration and duplicate-financial-action tests must be release blockers.

## 7. Current repository implications

The current repository already contains useful foundations: identity/session history, organisation/venture scope checks, immutable policy grants and approval history, budget reservations, emergency-control events, a local provider credential bridge and procedure-publication separation-of-duties checks.

The source review has **not** established:
- A public multi-tenant workspace membership and resource authorization layer.
- A single side-effect execution broker.
- Durable agent-run execution, leases, invocation attempts and provider reconciliation.
- General secret brokerage for integrations and adapters.
- Tenant-safe cloud isolation across storage, queues, search, logs and model context.
- End-to-end security tests exercising all adapters and external effects.
- A completed public threat model review or penetration test.

These gaps are release blockers for unrestricted public autonomy, not reasons to discard the current implementation foundations.

## 8. Review and residual-risk decisions

The following need explicit approval before implementation:
1. Identity assurance and MFA/step-up requirements by action class.
2. Exact public tenant boundary and any permitted cross-workspace sharing.
3. Human approval and dual-control matrix for finance, communications, deployment and security.
4. Provider data-processing choices, retention and user consent.
5. Offline authority and maximum time-to-revocation.
6. Support access and break-glass policy.
7. Incident response, recovery objectives and security notification obligations.
8. Independent security review and penetration-test scope before public autonomous side effects.

Residual risk must be recorded per capability and accepted by an accountable human owner. A feature is not safe merely because it has an approval button.
