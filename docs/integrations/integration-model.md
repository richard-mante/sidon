# Integration Model

SIDON must both use external tools and receive events from external systems.

## Integration patterns
- **API clients:** read and write supported resources through explicit contracts.
- **Webhooks:** receive events such as failed CI runs, new support tickets, deployments, or payment status changes.
- **MCP-compatible tools:** standardized discovery and invocation of approved capabilities.
- **Scheduled jobs:** bounded polling or reconciliation where webhooks are unavailable.
- **Event bus:** normalize external events and route them to durable workflows.
- **External agent protocols:** consider A2A when interoperability with independently operated agents has concrete value.

## Event handling
An inbound event is authenticated, validated, deduplicated, normalized, assigned an organization/venture scope, recorded, and routed to a workflow. Handlers should be idempotent. Failed processing must be retryable and observable.

## Example: repository CI failure
1. A GitHub webhook reports a failed workflow.
2. SIDON verifies the signature and records the event.
3. The event router associates it with the correct venture and project.
4. The Operations Manager pauses any dependent release workflow.
5. A QA agent inspects the failure; an engineering agent receives a bounded investigation task.
6. Results and proposed changes are attached to the task.
7. Human approval is required before a consequential production release.

## Integration registry
Each integration declares owner, scope, authorized actions, credential reference, webhook configuration, rate limits, data classification, health status, and audit policy. Credentials are not exposed to an agent unless a specific tool call requires them and the runtime can protect them.

## Initial candidates
GitHub, deployment platforms, product analytics, email, CRM/support, calendars, and payment providers. Prioritize based on the first vertical slice rather than building a large connector catalogue immediately.


## Security and execution boundary

Integration adapters that perform user-authorised actions must be invoked through the [governed execution broker](../security-and-governance/execution-broker-architecture.md), not directly by an agent, model or UI. The broker owns identity, workspace scope, action digest, policy/approval, budget reservation, idempotency, dispatch, verification and audit.

Keep model inference as a distinct provider gateway. Inference still requires explicit data classification, workspace-safe prompt assembly, provider disclosure/consent, credential isolation, quota/cost controls and tenant-safe audit, but it is not automatically equivalent to sending a customer message, publishing content or moving funds.

The current NVIDIA/Ollama provider modules are inference adapters. Their existence does not establish a general-purpose business-tool broker, and the integration patterns in this document are architectural guidance until each connector has a verified implementation and test suite.
