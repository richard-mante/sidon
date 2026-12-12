# SIDON Research Plan

**Status:** Active plan  
**Rule:** research findings must cite primary sources where possible, distinguish vendor claims from independent evidence and state the date/version inspected.

## 1. Product and market research

### Product categories to examine

- AI business operators and AI co-founder products.
- AI employees and agent workforces.
- General-purpose AI assistants with tool execution.
- CRM and sales automation platforms.
- Field-service management and appointment/job platforms.
- Freelancer/agency operating platforms.
- Workflow automation and integration platforms.
- Business operating systems for SMEs.
- AI coding/development environments and autonomous software engineering tools.

### Candidate products for comparison

These are a starting shortlist, not endorsements or a final competitor set:

- Polsia and other AI startup/business operator products.
- Lindy, Relevance AI and comparable agent/workflow platforms.
- HubSpot and lightweight CRM/sales automation products.
- Jobber and comparable field-service management products.
- HoneyBook and comparable freelancer/service-business tools.
- Zapier and n8n for automation/integration patterns.
- OpenAI, Anthropic and other assistant/computer-use experiences.
- GitHub Copilot, Cursor and comparable engineering agents.

For each product, examine: target segment, onboarding, core promise, daily workflow, autonomy, human oversight, integrations, customer acquisition, communication, payment handling, data ownership, pricing, limitations, trust controls and evidence of adoption. Do not infer competitor capability from marketing claims alone.

## 2. User research

The research plan should validate, not merely assume, the following segments:

- Independent tradesperson/service provider.
- Freelancer/consultant/creator.
- Small business owner with one or more workers.
- SaaS founder.
- Software developer.
- Organisation administrator/team lead.

For each segment, capture:
- The job they are trying to get done.
- Current tools and workarounds.
- Frequency and economic value of the problem.
- Where human judgment or physical work is essential.
- Data they would need to provide.
- Actions they would trust SIDON to perform.
- Actions they would always want to approve.
- Preferred communication channels.
- Connectivity/device constraints.
- Willingness to pay and measurable success outcome.

Do not choose a first vertical from intuition alone. Compare urgency, frequency, willingness to pay, accessibility of pilot users, workflow repeatability, integration burden, regulatory risk and cost-to-serve.

## 3. Technical research

Evaluate options only against documented requirements. Candidate areas:

| Area | Candidates / alternatives | Evaluation criteria |
|---|---|---|
| Web app | Next.js App Router, current React/Vite SPA, other suitable React approaches | SEO/public pages, authenticated app, routing, server needs, static export, shared UI |
| Desktop/mobile shell | Tauri 2, platform-native shells, other cross-platform options | Linux support, Android maturity, filesystem access, notifications, background execution, packaging |
| Cloud runtime | Modular monolith plus workers, managed workflow platform, self-hosted orchestrator | Durability, retries, visibility, local/cloud parity, operational burden |
| Database | PostgreSQL, SQLite, hybrid local SQLite + cloud PostgreSQL | Transactions, isolation, concurrency, offline sync, migration and backup |
| Workflow engine | Application-owned state machine, Temporal-class durable engine, other managed/self-hosted options | Durable waits, timers, leases, retries, cancellation, human approval and recovery |
| Events/notifications | Transactional outbox, managed queue/event service, push/email/channel providers | Ordering, replay, delivery guarantees, idempotency, cost |
| Agent runtime | Custom bounded harness, framework candidates, model-native tool calling | Security, deterministic control, tool broker, state, evaluation, portability |
| Sandboxing | OS-level isolation, containers, microVMs, remote execution | Host protection, tenant separation, resource limits, reproducibility |
| Knowledge | SQLite/PostgreSQL FTS, graph projections, vector indexes | Provenance, exact search, semantic recall, tenant filtering, rebuildability |
| File storage | Local filesystem cache, S3-compatible object storage, managed object storage | Shared references, versioning, permissions, lifecycle, cost |
| Auth | Managed identity, self-hosted identity, application-owned identity | Public signup, organisations, passkeys/MFA, session revocation, tenant roles |
| Payments | Ghana-supported providers and international alternatives | Local rails, webhooks, refunds, settlement, fees, compliance and developer quality |
| Messaging | Official WhatsApp Business, email, SMS and push providers | Consent, template requirements, webhooks, deliverability, regional availability |
| Observability | OpenTelemetry-compatible traces/metrics/logs and hosted/self-hosted backends | Correlation, privacy, cost, retention and incident usefulness |

## 4. Research deliverables

- Competitor and adjacent-product matrix.
- Persona/job evidence matrix.
- User journey and workflow catalogue.
- Technology options reports with citations and dated versions.
- Architecture risk register.
- Proposed ADRs for high-impact technical decisions.
- Proof-of-concept results only where documentation and available evidence are insufficient.

## 5. Source quality rules

1. Prefer official product documentation, API references, security documentation, pricing pages and release notes for factual capabilities.
2. Use independent reviews and community discussions to understand real-world limitations, but label anecdotal evidence.
3. Record version, date, region and plan tier where relevant.
4. Never assume an integration is available in Ghana or another target market until provider coverage and account eligibility are confirmed.
5. Do not recommend automated scraping or unsolicited outreach as a default acquisition strategy.
6. Record legal/privacy questions for qualified review; product research is not a legal opinion.
7. Keep a source register with URL, publisher, publication/update date, access date, claims supported and confidence.

## 6. Research instruments

- [User research guide](user-research-guide.md) defines non-leading interviews, persona prompts, evidence capture and a segment scorecard.
- [Technology options matrix](technology-options-matrix.md) records candidate technologies, constraints, evaluation criteria and proposed proof-of-concepts.

## 7. Research sequence

1. Clarify the first target segments and their highest-value jobs.
2. Compare AI operator/agent products and identify differentiation.
3. Compare CRM, field-service, freelancer and small-business operating workflows.
4. Research communication and payment provider constraints for target markets.
5. Research cloud/local execution, durable workflows and Tauri/Next.js options.
6. Research tenant isolation, identity, data lifecycle and security.
7. Consolidate findings into proposed architecture decisions and validated user journeys.
