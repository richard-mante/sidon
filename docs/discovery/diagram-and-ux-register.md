# SIDON Diagram and UX Artefact Register

**Status:** Planned inventory — diagrams are not yet approved architecture  
**Editable source format:** diagrams.net / draw.io XML (`.drawio`)  
**Export formats:** SVG for documentation and PNG only where previews are useful  
**Rule:** a diagram must represent an agreed or clearly labelled proposed design, never imply an unimplemented feature is live.

## 1. Diagram conventions

Every draw.io file must:
- Be editable in diagrams.net without conversion.
- Have a clear title, purpose, scope, owner/status and last-reviewed date.
- Use consistent notation, legend, boundary styles and naming.
- Distinguish existing implementation, target design, external systems, trust boundaries and open questions.
- Show direction and meaning on every relationship; avoid unlabeled lines.
- Include error, denial, retry, approval and recovery paths where applicable.
- Link to the relevant specification, user flow, ADR and requirement IDs.
- Avoid putting secrets, personal data or real customer information in examples.
- Be reviewed for readability at normal zoom and exported as SVG.
- Be kept in sync with implementation and ADR changes.

Suggested visual categories:
- Existing/verified: solid green/neutral outline with a legend entry.
- Target/proposed: dashed outline.
- External provider/system: distinct boundary.
- Human decision/approval: explicit human actor and decision node.
- Security boundary: labelled boundary enclosure.
- Data store: database symbol with ownership and durability notes.
- Event/message: labelled event or message connector.
- Unknown/open: visibly annotated; never silently filled with an assumption.

Colors are illustrative only; meaning must also be conveyed by labels and line styles.

## 2. Platform and system architecture diagrams

| ID | Diagram | Coverage | Required views | Status |
|---|---|---|---|---|
| SYS-01 | System context | Users, workspaces, SIDON, external providers | Context/container boundary, actors, external systems, trust zones | Draft created: [draw.io source](../diagrams/drawio/SYS-01-system-context.drawio) |
| SYS-02 | Platform capability map | All product capabilities | Capability hierarchy, dependencies, shared foundations | Open |
| SYS-03 | Target platform architecture | Whole SIDON platform | Experience, control, intelligence, execution, data and integration planes | Open |
| SYS-04 | Current-to-target architecture | Existing repository vs target | Preserve, extend, migrate, replace, retire | Open |
| SYS-05 | Client architecture | Web, desktop, Android | Shared UI/domain contracts, platform adapters, API boundaries | Open |
| SYS-06 | Local runtime architecture | Desktop/local execution | Tauri host, local runtime, SQLite, filesystem scope, IPC and offline | Open |
| SYS-07 | Cloud runtime architecture | Hosted execution | API/control plane, workers, durable workflows, storage, event delivery | Open |
| SYS-08 | Hybrid execution and sync | Local/cloud cooperation | Ownership, task placement, offline queue, sync, conflicts, reconnect | Open |
| SYS-09 | Deployment topology | Environments and infrastructure | Dev, staging, production, networks, secrets, backups, observability | Open |

## 3. Domain and data diagrams

| ID | Diagram | Coverage | Required views | Status |
|---|---|---|---|---|
| DOM-01 | Person and identity model | User, identity, device, session | Identity lifecycle, authentication and revocation | Open |
| DOM-02 | Workspace and organisation model | Personal workspace, organisation, business, team, location, project | Ownership, membership, roles, scope inheritance | Open |
| DOM-03 | Human and AI workforce | People, agents, skills, responsibilities | Assignment, accountability, delegation, handoff | Open |
| DOM-04 | Customer and commercial model | Lead, contact, customer, deal, quote, job, booking, invoice | Relationships, lifecycle, state ownership | Open |
| DAT-01 | Canonical data ownership | Domain stores and services | Write ownership, read models, references, retention | Open |
| DAT-02 | Event and outbox model | Domain events, delivery, replay | Transaction boundary, idempotency, cursor/replay | Open |
| DAT-03 | Files and knowledge model | Drive, source, document, chunk, entity, claim, evidence | Provenance, access, versioning and reuse | Open |
| DAT-04 | Tenant isolation model | Database, object storage, queues, cache, logs, search | Isolation enforcement and bypass risks | Open |

## 4. Intelligence, execution and governance diagrams

| ID | Diagram | Coverage | Required views | Status |
|---|---|---|---|---|
| INT-01 | Conversational request lifecycle | Chat/voice to action | Intent, context, clarification, plan, policy, response | Open |
| INT-02 | Proactive intelligence loop | Signals to recommendations | Signal ingestion, evidence, ranking, feedback, notification | Open |
| INT-03 | Knowledge retrieval lifecycle | Source to context package | Ingest, normalize, index, retrieve, cite, evaluate | Open |
| WRK-01 | AI workforce architecture | Agents, skills, tools, teams | Registry, versions, assignment, evaluation and lifecycle | Open |
| EXE-01 | Durable workflow lifecycle | Work from request to outcome | Start, schedule, waits, retries, leases, cancellation, recovery | Open |
| EXE-02 | Agent run lifecycle | Agent execution | Context, model, tool broker, artifacts, evidence, verification | Open |
| EXE-03 | Autopilot policy model | Autonomy and controls | Delegation levels, capability grants, limits, approval and stop | Open |
| GOV-01 | Authorization decision flow | Every protected action | Principal, scope, policy, approval, budget, broker, audit | Open |
| GOV-02 | Approval and revocation lifecycle | Human oversight | Exact payload, expiry, decision, revocation and invalidation | Open |
| GOV-03 | Threat model and trust boundaries | Platform security | Assets, actors, threats, mitigations, residual risk | Open |

## 5. Business operations and integration diagrams

| ID | Diagram | Coverage | Required views | Status |
|---|---|---|---|---|
| BUS-01 | Opportunity-to-customer lifecycle | Prospect through retention | Discover, qualify, consent, contact, deal, convert, retain | Open |
| BUS-02 | Service-business lifecycle | Field/trades work | Enquiry, estimate, booking, assignment, job, evidence, invoice, payment | Open |
| BUS-03 | Freelancer/client lifecycle | Client services | Lead, discovery, proposal, agreement, project, delivery, invoice | Open |
| BUS-04 | SaaS venture lifecycle | Founder/software product | Idea, validation, product, engineering, launch, growth, support | Open |
| COM-01 | Communication architecture | Inbox, email, WhatsApp, SMS, push, voice | Channel adapters, consent, templates, routing and delivery events | Open |
| FIN-01 | Payment and reconciliation lifecycle | Payment providers | Intent, provider request, customer approval, webhook, verification, settlement | Open |
| INTG-01 | Integration lifecycle | External applications | OAuth/credentials, scopes, webhooks, retries, disconnect and revocation | Open |
| NOT-01 | Notification lifecycle | In-app, desktop, mobile, email | Event, preferences, delivery, acknowledgement, escalation | Open |

## 6. User-flow diagram register

Each journey must have a detailed flow with happy path, alternatives, validation, permission checks, failure paths, human intervention and recovery.

| ID | Journey | Personas | Status |
|---|---|---|---|
| UF-01 | Public signup, identity and first workspace | Individual, business owner | Draft created: [draw.io source](../diagrams/drawio/UF-01-first-run-onboarding.drawio) |
| UF-02 | Create a personal workspace and describe a goal | Individual | Open |
| UF-03 | Create a business and complete assisted setup | Tradesperson, freelancer, SME owner | Open |
| UF-04 | Invite a collaborator and assign scoped responsibility | Owner, human worker | Open |
| UF-05 | Configure AI capability and autonomy boundaries | Owner, administrator | Open |
| UF-06 | Submit a request and clarify missing context | All | Open |
| UF-07 | Accept, modify or dismiss a proactive recommendation | All | Open |
| UF-08 | Delegate work and monitor background execution | All | Open |
| UF-09 | Request approval, inspect exact action and decide | Owner, approver | Open |
| UF-10 | Pause, revoke or emergency-stop work | Owner, administrator | Open |
| UF-11 | Discover a prospect and assess source/relevance | Freelancer, business owner | Open |
| UF-12 | Prepare and send authorised outreach | Sales/business owner | Open |
| UF-13 | Receive and process an inbound customer enquiry | Service provider | Open |
| UF-14 | Quote, book, assign worker and complete a job | Tradesperson, worker, customer | Open |
| UF-15 | Issue invoice and reconcile payment | Business owner, customer | Open |
| UF-16 | Start a venture from an idea and validate demand | Founder | Open |
| UF-17 | Connect repository and delegate engineering work | Developer, technical founder | Open |
| UF-18 | Receive task completion, failure and attention notifications | All | Open |
| UF-19 | Work offline and resolve sync/reconnect states | Desktop/mobile user | Open |
| UF-20 | Export data, close workspace and delete account | User, administrator | Open |

## 7. UI mockup and prototype inventory

Mockups follow approved journeys and information architecture. Do not design screens before their user purpose, entry/exit conditions, data and actions are specified.

| ID | Screen / experience | Required states | Status |
|---|---|---|---|
| UX-01 | Public landing and signup | New, validation, error, success | Open |
| UX-02 | First-run onboarding | Empty, conversational setup, suggestions, skip/resume | Open |
| UX-03 | Workspace switcher | Personal, multiple organisations, no access | Open |
| UX-04 | Adaptive home / Today | Priorities, recommendations, empty, offline, attention | Open |
| UX-05 | SIDON Central | Conversation, voice, plan, execution, approval, error | Open |
| UX-06 | Activity and notification inbox | Unread, read, failed delivery, actionable event | Open |
| UX-07 | People and collaborators | Invite, role/scope, pending, suspended | Open |
| UX-08 | AI workforce | Capability catalogue, configured, disabled, running | Open |
| UX-09 | Customer/lead workspace | New, qualified, contacted, converted, opted out | Open |
| UX-10 | Jobs and appointments | Calendar, list, map/context, assigned, delayed, complete | Open |
| UX-11 | Quotes and invoices | Draft, sent, accepted, overdue, paid, disputed | Open |
| UX-12 | Payment status | Pending, provider-confirmed, failed, refunded | Open |
| UX-13 | Knowledge and Drive | Browse, search, preview, permission denied, sync | Open |
| UX-14 | Projects / engineering | Repository scan, backlog, change, test evidence | Open |
| UX-15 | Autopilot control centre | Policies, scopes, budgets, active work, emergency stop | Open |
| UX-16 | Insights and recommendations | Evidence, uncertainty, action, feedback | Open |
| UX-17 | Organisation settings | Members, roles, billing, integrations, security | Open |
| UX-18 | Platform admin/support | Tenant health, support, audit, abuse controls | Open |

## 8. Artefact completion criteria

A diagram or mockup is complete only when:
- It maps to approved requirement IDs and a written specification.
- It distinguishes existing behaviour from target/proposed behaviour.
- It has a clear legend and no unexplained connectors.
- All relevant failure, denial, retry, approval and recovery paths are present.
- The linked user flows and implementation contracts agree.
- The founder has reviewed the intended experience and architecture.
- The source file and rendered export are committed together.


## Added flow

| ID | Artefact | Purpose | Status |
|---|---|---|---|
| UF-02 | [Goal to verified execution](../diagrams/drawio/UF-02-goal-to-verified-execution.drawio) | End-to-end lifecycle from user intent through context, planning, policy, exact-payload approval, durable execution, live re-checks, idempotent tool invocation, independent verification, audit and notification. Includes denial/revocation and recovery branches. | Draft; proposed target flow, not current implementation. |


## Added security architecture artefact

| ID | Artefact | Purpose | Status |
|---|---|---|---|
| SEC-01 | [Governed execution broker](../diagrams/drawio/SEC-01-governed-execution-broker.drawio) | Trusted enforcement boundary joining identity, workspace authorization, typed action digest, policy, approval, budget, durable execution, live revocation checks, isolated adapters, verification, audit and notification. | Draft target architecture; not implemented. |

| SEC-02 | [Public platform threat model](../security-and-governance/threat-model.md) | Assets, trust boundaries, 18 abuse/threat cases, required controls, high-risk scenarios and adversarial test programme for public multi-tenant autonomy. | Initial draft; requires security review. |

| DM-02 | [Durable execution lifecycle](../diagrams/drawio/DM-02-execution-lifecycle.drawio) | Proposed action/invocation states from proposal and authorization through dispatch, provider reconciliation, verification, partial success, cancellation and compensation. | Draft target state machine; not implemented. |


## Added workspace security artefact

| ID | Artefact | Purpose | Status |
|---|---|---|---|
| SEC-03 | [Workspace authorization model](../diagrams/drawio/SEC-03-workspace-authorization-model.drawio) | Human and service principals, explicit workspace context, membership/role bindings, resource ownership, authorization, governed execution, explicit sharing, platform support and tenant enforcement across data planes. | Draft target architecture; not implemented. |
| SEC-04 | [Workspace authorization specification](../security-and-governance/workspace-authorization.md) | Detailed identity, membership, resource authorization, service delegation, cross-workspace sharing, tenant isolation, support access, migration and test requirements. | Proposed; requires product/security review. |


| SEC-05 | [Authorization permission catalogue](../security-and-governance/authorization-permission-catalogue.md) | Typed permission taxonomy, illustrative role presets, resource scope, risk overlays, decision semantics, reason codes, API guidance and adversarial acceptance tests. | Proposed; requires product/security review. |


| SEC-06 | [Runtime route authorization audit](../security-and-governance/runtime-route-authorization-audit.md) | Inventory of the current runtime route surface, authentication/principal coupling, legacy scope guards, implicit defaults, founder-only routes, model utility policy and P0–P3 migration sequence. | Source-inspected; proposed remediation. |
