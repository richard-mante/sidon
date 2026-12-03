# Multi-Venture Portfolio Model

**Status:** Required architecture capability, based on accepted ADR 0006.

## Purpose
One SIDON installation manages a portfolio of independent ventures. The factory provides shared infrastructure and oversight while each venture retains its own business context, private data, permissions, budgets, and operational history.

## Hierarchy
Organization → Venture → Project → Work items and artifacts.

Departments and agent definitions may be organization-wide templates, but each task execution is explicitly scoped to a venture or to an explicitly authorized organization-level task.

## Venture record
A venture should have:
- Stable ID, name, description, lifecycle status, and owner.
- Business thesis, target market, and current strategy.
- Portfolio-level priority and allocated budget.
- Members and role assignments.
- Projects, workflows, agents and agent runs.
- Private knowledge, memory, artifacts, evidence, and decisions.
- Integrations and credential references.
- Model/data processing policy.
- Metrics, incidents, and operating reports.

## Isolation rules
1. Every venture-owned record has a venture ID.
2. Every task, run, artifact, memory entry, evidence item, integration and audit event has an explicit scope.
3. Queries are scoped by authorization in the data-access layer; UI filtering is not a security boundary.
4. Agent context assembly may retrieve only records authorized for that run.
5. Credentials are scoped to a venture and action; agents receive references/capabilities, not raw secret values.
6. Shared templates and skills are separate from venture-private knowledge.
7. Cross-venture learning is opt-in and sanitized; no private source content is copied into shared memory by default.
8. Organization-level portfolio reporting may aggregate approved metrics but must not expose private underlying records to unauthorized users.

## Shared versus private assets

### Shared factory assets
- Agent definitions and reusable role templates.
- Generic skills and evaluation suites.
- Model profiles and benchmarks.
- Tool adapters and integration implementations.
- Approved public research methods and sanitized lessons.

### Venture-private assets
- Strategy, customer records, interviews, product roadmaps, code, credentials, financials, internal discussions, and operational data.
- Venture-specific agent instructions, memory, and private skills unless explicitly promoted.

## Portfolio operations
The Operations Manager can prioritize work across ventures using explicit portfolio priorities, budget allocations, deadlines, and policy. It must not silently borrow a venture's budget or credentials to serve another venture.

## Required tests
- Venture A agent cannot retrieve Venture B private memory.
- Venture A task cannot use Venture B integration credentials.
- An artifact reference from another venture is denied without an explicit grant.
- Shared skill promotion preserves provenance and removes private data.
- Portfolio reports expose only authorized aggregate data.
- Archived venture access follows retention and legal policy.
