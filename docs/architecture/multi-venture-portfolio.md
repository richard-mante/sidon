# Organization and Multi-Venture Architecture

**Status:** Accepted private-edition direction; SaaS tenancy is a future extension.

## Purpose

SIDON begins with one founder-controlled organization containing multiple independent software ventures. The data model establishes clear organization and venture boundaries from the first migration without pretending external customer tenancy is already being launched.

The portfolio is also the primary product entry environment. It is not merely a selector hidden inside an administration screen.

## Hierarchy

Founder / Owner → Organization → SIDON Central → Portfolio → Ventures → Projects → Workflows, tasks, agents and artifacts.

An organization is the top-level ownership, policy and data boundary. A venture is an independently tracked software business or product initiative within the founder's organization. A project is a bounded delivery or operational area within a venture.

## Portfolio experience

The founder opens SIDON into a visual, explorable portfolio of ventures. Each venture has a recognizable identity and truthful state indicators. The portfolio may summarize activity, milestones, risks, opportunities, financial/operational signals and important decisions where supported by real records.

The founder can enter a venture, return to the portfolio, create a venture through conversation and contextual inputs, and communicate with SIDON Central. Portfolio-level summaries are not a blanket data grant: agents and services still require explicit cross-venture authorization.

Shared platform health and runtime status must be distinguishable from venture performance. Do not invent metrics or simulated activity to fill empty states.

## Venture record

A venture may contain:
- Identity, description, lifecycle and business thesis.
- Software products, customers, target users and product strategy.
- Objectives, milestones, metrics and approved operating plans.
- Projects, tasks, workflows, agent assignments and skill versions.
- Private knowledge, memory, evidence, decisions, conversations, code and artifacts.
- Budgets, revenue/cost records, forecasts and usage.
- Integration references, credential references and data policies.
- Reliability objectives, incidents, risks and operational reports.

## Venture environment

Selecting a venture enters a coherent environment with connected perspectives:
- Overview and intelligence: thesis, objectives, progress, metrics, analysis, risks and recommendations.
- Operations Universe: event-derived graph and timeline for real work across departments and agents.
- Knowledge Universe: provenance-aware graph of sources, concepts, claims and relationships.
- Departments and agents: capabilities, assignments, status, outputs and contextual conversations.
- Projects: deliverables, milestones, dependencies, decisions and evidence.
- Conversations: venture-scoped dialogue with venture intelligence, departments and agents.
- Administration: settings, budgets, integrations, policies and access.

These perspectives share canonical records and runtime contracts; they are not separate applications or duplicate task trackers.

## Independence

1. Each venture has its own objectives, operating context, private data, memory, artifacts, credentials, budgets, conversations and financial records.
2. Agents are assigned to ventures and tasks with explicit permissions; no agent gains broad access merely because it is part of SIDON.
3. SIDON Central provides shared runtime services, generic agent capabilities, approved specialist services, governance and authorized portfolio reporting.
4. Cross-venture access is denied by default. Sharing requires explicit scope, purpose, data set, duration and audit record.
5. One venture cannot spend another venture's budget or use its credentials.
6. Shared costs are allocated transparently and do not silently mutate venture books.
7. A venture should remain operable if another venture is paused, except for documented shared-service dependencies.
8. The founder retains authority over material strategy, legal commitments, major spending and portfolio-level decisions.

## Agent leadership, not human management

A venture may have a coordinating executive agent or venture lead responsible for coordinating that venture's agent work within delegated authority. This is a software role, not management of human employees. SIDON does not hire, supervise, evaluate, compensate or discipline people.

## Shared versus private assets

**Shared platform assets:** generic agent templates, skills, evaluation suites, model profiles, tool adapters, approved infrastructure and sanitized lessons.

**Venture-private assets:** strategy, customer records, product roadmaps, source code, credentials, financial records, private discussions, private memory and venture-specific operating knowledge.

Shared learning must be sanitized, provenance-preserving and explicitly promoted. Private customer or venture data must not become shared training material by default.

## Future SaaS extension

When external commercialization is approved, the organization boundary becomes the tenant boundary. Every tenant receives isolated users, roles, agent configurations, workflows, knowledge, integrations, credentials, budgets, audit logs and data lifecycle controls. Internal ventures remain child business/product contexts within the founder's organization; customer organizations must not be modeled as ventures owned by the founder.

Tenant isolation must be enforced in the data access layer, job execution, storage, search, vector retrieval, caches, logs, observability, backups, exports and integrations—not merely by UI filtering.

## Required tests

- Venture A cannot retrieve Venture B memory, code, credentials or financial records without an explicit grant.
- An agent cannot escape its organization or venture scope through tool arguments, retrieval, conversation or workflow events.
- Shared services receive only the minimum approved context.
- A revoked grant immediately prevents future access.
- Exports and backups preserve organization and venture boundaries.
- Portfolio reports reveal only authorized data.
- Tenant-isolation tests cover all data and execution paths before SaaS launch.
