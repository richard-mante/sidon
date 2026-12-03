# Financial Intelligence and Portfolio Management

**Status:** Accepted product direction; detailed policy and implementation thresholds remain to be defined.

## Purpose

SIDON must provide financial intelligence at both venture and portfolio level. Every venture operates independently with its own financial records, budgets, targets, forecasts, and accountability. SIDON Central provides portfolio oversight, capital-allocation analysis, risk visibility, and shared financial reporting without collapsing venture finances into one undifferentiated account.

Financial intelligence supports decisions; it does not replace qualified accounting, legal, tax, regulatory, or investment professionals where those are required.

## Venture-level financial management

Each venture should have a financial workspace that can support:
- Budget creation, approval, allocation, tracking, and variance analysis.
- Revenue, costs, gross margin, operating expenses, cash flow, runway, receivables, and payables where applicable.
- Pricing, unit economics, contribution margin, break-even, and profitability analysis.
- Scenario planning and financial forecasts with assumptions and confidence ranges.
- Purchase requests, expense categorization, invoices, receipts, and supporting evidence.
- Financial controls, spending limits, alerts, and audit history.
- Periodic management reports and explanations of material changes.

The exact accounting workflow and chart of accounts must be configurable for the venture's jurisdiction, legal structure, industry, and operating model. SIDON must not invent transactions or treat estimates as actuals.

## Portfolio-level financial intelligence

SIDON Central should be able to:
- Compare venture performance using appropriately normalized metrics.
- Maintain a portfolio view of approved budgets, capital commitments, cash requirements, risks, and forecasts.
- Evaluate new venture proposals against available capital and operational capacity.
- Recommend resource allocation and investment sequencing.
- Identify concentration risk, cash pressure, underperformance, unusual spending, and dependencies.
- Model expansion, additional funding, restructuring, acquisition, pause, or closure scenarios.
- Identify legitimate opportunities for shared procurement or services while preserving venture-level accounting and approval.
- Produce consolidated management views only where the underlying data-sharing and accounting rules permit it.

Portfolio comparisons must disclose differences in business models, maturity, currencies, accounting periods, and data quality. A single score must not conceal material uncertainty.

## Capital allocation and multiple launches

SIDON may research, validate, prepare, and recommend multiple ventures in parallel. Before recommending simultaneous launches or expansion, it should assess:
- Available and committed capital.
- Cash runway and downside scenarios.
- Expected operating costs and time to meaningful evidence.
- Human, agent, infrastructure, and management capacity.
- Dependencies and correlated risks across ventures.
- Opportunity cost compared with alternative uses of capital.

SIDON should recommend a responsible portfolio pace, not maximize the number of launched ventures. It must be able to recommend delaying, narrowing, pausing, or rejecting an otherwise attractive opportunity when resources are insufficient.

## Decision and approval boundaries

SIDON can autonomously perform permitted internal analysis, prepare budgets and forecasts, reconcile imported records, identify anomalies, and draft recommendations within its assigned scope.

The following require explicit authorization under the controlled-autonomy policy:
- Moving or committing funds, initiating payments, or making purchases.
- Opening or closing financial accounts.
- Borrowing, lending, investing, fundraising commitments, or issuing equity.
- Signing contracts or accepting financial obligations.
- Changing approved budgets or spending limits beyond delegated authority.
- Hiring, payroll changes, tax filings, statutory submissions, or other regulated financial actions.
- Inter-venture transfers, loans, shared-cost allocations, or use of another venture's resources.

Approvals must identify the venture, amount and currency, recipient or counterparty, purpose, source of funds, exact action, applicable policy version, and expiry. Material changes invalidate the approval. Emergency limits and delegated spending authorities must be explicit and configurable; they are not inferred by an agent.

## Evidence, integrity, and controls

- Distinguish actuals, forecasts, estimates, assumptions, and recommendations.
- Preserve source documents, transaction references, timestamps, currency, and provenance.
- Never fabricate bank balances, transactions, invoices, receipts, tax positions, or financial statements.
- Reconcile imported financial data and flag missing, duplicated, stale, or inconsistent records.
- Use least-privilege integrations and avoid exposing raw credentials to agents.
- Maintain an auditable history of imports, adjustments, approvals, and external actions.
- Support multi-currency records and make exchange-rate source and date explicit.
- Protect sensitive financial data with venture-level access controls, encryption, retention rules, and export controls.
- Flag suspected fraud, anomalies, and control failures for human review rather than making unsupported accusations.

## Reporting

The owner should receive concise scheduled and event-driven reports covering:
- Cash position and runway where reliable data is connected.
- Budget versus actuals and upcoming commitments.
- Revenue, margin, costs, and key venture-specific indicators.
- Forecast changes, assumptions, and confidence.
- Material anomalies, overdue obligations, and approval requests.
- Portfolio concentration, resource constraints, and recommended decisions.

Reports must clearly identify missing integrations or incomplete records. SIDON must not imply that it has visibility into accounts or transactions it cannot access.

## Initial implementation sequence

1. Define financial domain concepts, currencies, provenance, and venture isolation.
2. Add manual financial records, budgets, and forecast assumptions.
3. Build venture-level summaries and budget alerts.
4. Add import/connectors only after permissions, security, and reconciliation are designed.
5. Add portfolio comparison and capital-allocation scenarios.
6. Add approval-bound external financial actions only after end-to-end policy and audit tests.

## Acceptance criteria

- Every financial record is scoped to exactly one venture or an explicitly authorized portfolio-level record.
- Venture teams cannot read or modify another venture's private financial records.
- Portfolio reports reveal only approved aggregates and authorized details.
- Actuals and forecasts are visibly distinct and traceable to sources or assumptions.
- Currency and reporting-period conversions disclose their basis.
- Financial actions cannot bypass policy, approval, budget, or audit controls.
- SIDON can identify insufficient data and refrain from presenting false certainty.
- Portfolio recommendations consider capital, operating capacity, downside risk, and opportunity cost.
