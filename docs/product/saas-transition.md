# Future SIDON SaaS Transition

**Status:** Future direction only. Not part of the initial private release.

## Principle

SIDON is first built and operated for its founder. A commercial edition is considered only after real-world use demonstrates that the platform is useful, reliable, secure, supportable and economically viable.

The SaaS edition should be a configurable agent operations platform, not a one-size-fits-all collection of fixed business workflows.

## Customer configuration

An organization should be able to configure, within plan and policy limits:
- Operational goals and enabled capability modules.
- Agent roles, approved skills and task templates.
- Workflow definitions, schedules and escalation paths.
- Organization knowledge and approved data sources.
- Integrations, API connections and webhooks.
- Data retention, processing region and remote-model preferences where supported.
- Budgets, usage limits, approvals and access roles.
- Reporting, notifications and audit access.

Customers may eventually create specialized agents and workflows, while SIDON-provided templates and capabilities remain available. Customer-created agents remain constrained by the same platform policy engine and tool broker.

## Tenant boundary

Each subscribing organization is a tenant with independent identity, users, roles, agent configurations, memory, workflows, files, integrations, credentials, budgets, audit logs and billing records. Cross-tenant access is denied by architecture and tested continuously.

Internal founder ventures and external customer tenants must be represented distinctly. The founder's portfolio must never become a shared customer tenant.

## Commercial platform requirements

Before launch, design and validate:
- Tenant provisioning, suspension, deletion and export.
- Authentication, organization membership, roles and session security.
- Strong tenant isolation across database, object storage, search, caches, queues, logs, analytics and backups.
- Tenant-scoped agent execution, credentials and integrations.
- Usage metering, quotas, subscription lifecycle and billing reconciliation.
- Plan entitlements and transparent limits.
- Abuse prevention, rate limits and resource isolation.
- Data residency, privacy, retention, deletion and incident response.
- Customer support, service health, status communication and operational runbooks.
- Upgrade compatibility and tenant-safe migrations.

## Deployment options

The eventual commercial deployment model is open. It may include hosted runtime, customer-managed/local runtime or a hybrid connection, depending on security, latency, regulatory and cost requirements. Do not promise deployment modes before they are built and supported.

## Pricing direction

Pricing should be tied to understandable capability and resource dimensions: agent/workflow limits, execution usage, model consumption, storage, integrations, support level and deployment option. Do not set prices until cost-to-serve and customer willingness to pay are measured.

## Transition sequence

1. Founder-only operation.
2. Evidence-backed private product maturity.
3. Internal hardening and independent security assessment.
4. Limited design-partner pilot with explicit consent and support.
5. Tenant isolation and billing validation.
6. Commercial launch only after readiness gates pass.

## Non-goals

The SaaS edition is not an employee-management platform and does not give agents unrestricted authority over customer systems. Each organization controls its own agents, data, integrations, permissions and approval policies.
