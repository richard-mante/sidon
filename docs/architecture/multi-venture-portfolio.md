# Multi-Venture Portfolio Model

**Status:** Required architecture capability, based on accepted ADR 0006.

## Purpose

One SIDON installation manages a portfolio of independent ventures. SIDON Central provides shared infrastructure, portfolio oversight, and governance while each venture retains its own business identity, leadership, objectives, private data, finances, permissions, and operational history.

A venture is not merely a department or project. It is an independently operated business environment within the SIDON portfolio.

## Hierarchy

Founder / Principal → SIDON Central → Independent Ventures → Venture leadership and departments → Projects, workflows, agents, and work items.

Each venture has an AI CEO or equivalent executive agent responsible for coordinating its daily operations within delegated authority. Its operating team is assembled from dedicated venture agents and, where appropriate, shared SIDON specialists. SIDON Central oversees the portfolio and shared services; it does not silently take over a venture's daily management.

## Venture record

A venture should have:
- Stable ID, name, description, legal status, lifecycle status, and accountable owner.
- Business thesis, target market, products/services, and current strategy.
- Venture-level executive role and operating structure.
- Objectives, key results, performance indicators, and approved operating plan.
- Portfolio priority, approved budget, capital allocation, and spending limits.
- Dedicated agents, departments, workflows, projects, and role assignments.
- Separate customers, suppliers, partners, contracts, and operational records.
- Private knowledge, memory, artifacts, evidence, decisions, and communications.
- Financial records, forecasts, accounts/integration references, and audit history.
- Integrations and credential references.
- Model/data processing policy, incidents, risks, and operating reports.

## Independence and accountability

1. Each venture owns its own strategy, plans, customers, products, operations, records, and performance targets.
2. Each venture's AI CEO coordinates routine work within delegated policy and budget.
3. Venture leadership is accountable for operational outcomes and must report material risks, exceptions, and performance to SIDON Central.
4. SIDON Central may set portfolio-wide guardrails, allocate approved shared resources, compare authorized performance indicators, and coordinate cross-venture dependencies.
5. Central oversight does not grant unrestricted access to venture-private information or credentials.
6. A venture cannot spend another venture's budget, use its credentials, or make commitments on its behalf.
7. Material strategic changes, legal formation or dissolution, major capital commitments, acquisitions, inter-venture financing, and other reserved matters require the founder's explicit approval.
8. Every venture must be capable of operating its own workflows even when another venture is paused or unavailable, subject to explicitly declared shared-service dependencies.

## Shared versus private assets

### Shared factory assets
- Agent definitions and reusable role templates.
- Generic skills and evaluation suites.
- Model profiles and benchmarks.
- Tool adapters and integration implementations.
- Shared infrastructure and approved research methods.
- Sanitized lessons explicitly promoted for organization-wide use.
- Shared specialists whose access is granted for a specific task and scope.

### Venture-private assets
- Strategy, customer records, interviews, product roadmaps, code, credentials, financials, contracts, internal discussions, and operational data.
- Venture-specific agent instructions, memory, and private skills unless explicitly promoted.
- Budgets, forecasts, transaction data, supplier terms, and pricing information.

## Cross-venture collaboration

Ventures may request shared specialists, infrastructure, procurement, research, or other services from SIDON Central. Requests must identify the requesting venture, service provider, scope, cost-allocation method, data required, and approval status.

Cross-venture collaboration is explicit and auditable. Private information is not shared merely because two ventures belong to the same portfolio. Any shared skill or lesson must be sanitized, provenance-preserving, and approved under the knowledge-promotion process.

## Portfolio management intelligence

SIDON Central maintains an authorized portfolio view and helps the founder evaluate:
- Venture health, strategic fit, performance, and risk.
- Capital availability, commitments, runway, and resource capacity.
- Which opportunities should be researched, validated, launched, expanded, paused, or closed.
- Whether multiple launches can be supported simultaneously.
- Shared-service demand, bottlenecks, concentration risk, and dependencies.
- Portfolio-level scenarios and trade-offs.

SIDON should not maximize venture count. Recommendations must account for capital, operating capacity, management attention, correlated risk, and opportunity cost. The founder retains authority over major portfolio commitments.

## Financial independence

Each venture has its own budgets, financial records, forecasts, revenue, expenses, obligations, and reporting. SIDON Central may provide portfolio-level analysis and approved aggregate reporting. Inter-venture transfers, loans, shared-cost allocations, and use of another venture's resources require explicit authorization and auditable records.

See [Financial Intelligence and Portfolio Management](../finance/financial-intelligence.md).

## Required tests

- Venture A agent cannot retrieve Venture B private memory.
- Venture A task cannot use Venture B integration credentials.
- An artifact reference from another venture is denied without an explicit grant.
- Shared skill promotion preserves provenance and removes private data.
- Portfolio reports expose only authorized aggregate data.
- One venture cannot spend or commit another venture's budget.
- Shared-service access is scoped, attributable, and auditable.
- A venture can continue independent workflows when another venture is paused.
- Archived venture access follows retention and legal policy.
