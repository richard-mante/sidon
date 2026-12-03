# ADR 0008 — Independent Ventures and Financial Intelligence

- **Status:** Accepted product direction; detailed financial controls remain open.
- **Date:** 2026-12-03
- **Decision owners:** Founder / SIDON project owner
- **Related documents:** [Multi-venture portfolio model](../architecture/multi-venture-portfolio.md), [Financial intelligence](../finance/financial-intelligence.md), [Implementation plan](../../planning/implementation/README.md)

## Context

SIDON is intended to discover, validate, create, and operate businesses across industries. A single SIDON installation may manage multiple ventures at once. Those ventures need genuine operational independence, while the founder needs a reliable portfolio-wide view of performance, capital, and risk.

Without explicit boundaries, ventures could become loosely separated projects that share budgets, credentials, memory, and decision authority in unsafe ways. Financial oversight also needs to work at both venture and portfolio levels.

## Options considered

1. **One central operating team for every venture.** Simpler to coordinate, but creates a central bottleneck and weak venture accountability.
2. **Fully isolated venture stacks with no shared services.** Strong separation, but duplicates specialists and infrastructure unnecessarily.
3. **Independent venture leadership with shared, explicitly scoped central services.** Preserves accountability and isolation while allowing controlled reuse.

## Decision

Adopt option 3.

- Every venture is an independently operated business environment with its own AI CEO or equivalent executive lead, objectives, operating team, workflows, customers, records, budgets, finances, and private memory.
- SIDON Central provides portfolio oversight, governance, shared infrastructure, and specialist services. Shared services are requested, scoped, attributable, and auditable.
- Cross-venture data access, credential use, budget use, and financial transfers are denied by default and require explicit authorization.
- SIDON Central provides portfolio management intelligence, including capital-allocation analysis, capacity planning, risk monitoring, and authorized aggregate reporting.
- SIDON may research, validate, and prepare multiple ventures in parallel. Recommendations to launch or expand must account for capital, operating capacity, downside risk, dependencies, and opportunity cost.
- Each venture maintains its own financial records and reporting. Portfolio reporting must preserve source provenance and disclose missing data, currency and period differences, and uncertainty.
- The founder retains final authority over major strategic, legal, and financial commitments, including legal formation/dissolution, financing, acquisitions, payments outside delegated authority, and inter-venture transactions.

## Rationale

This model supports a growing portfolio without turning SIDON Central into a single overloaded operating team. Venture leadership creates clear accountability. Shared specialists and infrastructure avoid unnecessary duplication. Explicit data, credential, and financial boundaries protect each venture's independence. Portfolio intelligence helps the founder make informed resource-allocation decisions.

## Consequences

### Positive
- Ventures can develop their own strategies and operating rhythms.
- Central oversight can compare venture health and allocate approved resources.
- Shared services can be reused without granting blanket access.
- Financial records remain attributable to the correct venture.
- SIDON can prepare multiple opportunities while respecting portfolio capacity.

### Costs and risks
- Requires robust venture-level authorization and financial data isolation.
- Requires clear contracts for shared services and cost allocation.
- Portfolio comparisons can mislead if business models, currencies, maturity, or accounting periods differ.
- AI executive roles need bounded authority, measurable accountability, and escalation paths.
- Financial integrations and regulated activities require jurisdiction-aware controls and appropriate human/professional review.

## Revisit triggers

Revisit this decision if real operating experience shows that the venture leadership model creates excessive overhead, shared services cannot be safely scoped, portfolio reporting exposes sensitive information, or financial controls are insufficient for the jurisdictions and industries in which SIDON operates.
