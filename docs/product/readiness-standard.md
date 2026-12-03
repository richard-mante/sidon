# SIDON Product Readiness Standard

**Purpose:** Define evidence required before SIDON is exposed to external organizations as a supported SaaS product.

Readiness is a gate, not a self-declared status. Agent-generated confidence or a successful demo is insufficient.

## Gate 1 — Product usefulness

- Repeatedly completes defined end-to-end workflows in the founder's real operating environment.
- Produces useful software outcomes accepted against explicit criteria.
- Demonstrates real user/customer value, not merely internal agent agreement.
- Documents supported use cases, limitations and required human participation.

## Gate 2 — Reliability

- Durable task and workflow execution survives restarts and recoverable failures.
- Retries, timeouts, cancellation and duplicate events are tested.
- Backup, restore, export and disaster-recovery procedures are exercised.
- Service health, error rates, latency and task completion are observable.
- Known failure modes and incident runbooks exist.

## Gate 3 — Security and governance

- Threat model and data-flow inventory are reviewed.
- Authentication, authorization, secret management and least privilege are tested.
- Tool broker and policy enforcement cannot be bypassed by model output.
- Consequential actions require exact, auditable approvals.
- Security-critical changes require authorized review.
- Independent security assessment is completed before broad customer exposure.
- Vulnerability response and incident notification processes are documented.

## Gate 4 — Tenant isolation

- Tenant identity is enforced in all data and execution paths.
- Automated tests cover database, files, search/vector retrieval, caches, queues, logs, metrics, backups, exports and integrations.
- Cross-tenant access attempts fail closed.
- Tenant provisioning, suspension, export and deletion are verified.
- Customer data is not used for shared learning or training by default.

## Gate 5 — Performance and cost

- Workload benchmarks cover expected concurrency and realistic task complexity.
- Model and infrastructure costs are measured by tenant and workflow.
- Usage limits, quotas and backpressure are enforced.
- Pricing assumptions cover support, storage, model use, infrastructure and payment costs.
- Performance targets are published only after they are measured.

## Gate 6 — Customer operations

- Onboarding, configuration, documentation and support processes are usable.
- Service terms, privacy, retention, acceptable use and data-processing responsibilities are reviewed by qualified professionals.
- Status communication, incident handling and escalation are ready.
- Subscription lifecycle and billing reconciliation are tested.
- Customers can inspect agent actions, evidence, approvals and usage.

## Gate 7 — Controlled release

- A limited pilot has completed with explicit design-partner consent.
- No unresolved critical security or isolation issues remain.
- Rollback and tenant migration have been tested.
- The founder explicitly approves the commercial launch.

## Evidence register

Each gate should have an owner, evidence links, test results, date, known exceptions and an explicit pass/fail/deferred decision. The Evolution Engine may assemble evidence and identify gaps; it cannot unilaterally certify the product as ready.
