# ADR 0008 — Independent Software Ventures and Financial Intelligence

- **Status:** Accepted, with scope clarified by ADR 0009
- **Date:** 2026-12-03
- **Decision owners:** Founder / SIDON project owner
- **Related:** [Organization and multi-venture architecture](../architecture/multi-venture-portfolio.md), [Financial intelligence](../finance/financial-intelligence.md), [ADR 0009](0009-founder-first-software-first-agent-only.md)

## Context

The private SIDON edition supports the founder's portfolio of independent software ventures. Each venture needs separate objectives, projects, agent assignments, budgets, knowledge, integrations and financial records, while the founder needs authorized portfolio-level oversight.

## Decision

Adopt an organization-first, multi-venture model for the private edition.

- The founder's organization contains independent software ventures.
- Each venture has its own objectives, projects, agents, workflows, private data, credentials, budgets and financial records.
- SIDON Central provides shared platform services, governance and authorized portfolio intelligence.
- Shared specialists and services receive only explicitly scoped context.
- Cross-venture data access, credential use and spending are denied by default.
- Financial reporting preserves provenance and distinguishes actuals, estimates and forecasts.
- Agents may prepare recommendations; founder approval is required for reserved strategic, legal and financial commitments.
- Venture leadership is represented by coordinating agents, not human employee management.

## Consequences

**Positive:** supports multiple independent software products, reusable platform capabilities, cost attribution and portfolio-level insight.

**Costs and risks:** requires robust scope enforcement, audit, cost allocation, shared-service contracts and careful normalization of financial metrics.

## Revisit triggers

Revisit if actual use shows the venture model creates unnecessary overhead, isolation cannot be enforced, or a later commercial architecture requires a different tenant boundary.
