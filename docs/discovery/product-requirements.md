# SIDON Product Requirements — Discovery Baseline

**Status:** Draft target requirements for discovery; not a final PRD  
**Source:** Founder-confirmed direction in discovery conversations  
**Purpose:** capture the scope we must research and design before committing to detailed architecture.

## 1. Product definition

SIDON is intended to be a general-purpose AI co-founder and operating environment that helps a person or organisation start, organise and run work or a business. It combines conversational intelligence, proactive recommendations, a governed AI workforce, human collaboration, knowledge, durable execution, integrations and operational records.

SIDON is not merely a chatbot, CRM, agent marketplace, workflow builder or dashboard. It should understand a user's goals and context, help establish the right workspace and operating model, and then help carry work through to verified outcomes.

## 2. Target user groups

The following are discovery personas, not yet validated market segments:

1. **Individual / personal operator:** wants help organising goals, projects, commitments and recurring work.
2. **Independent professional:** freelancer, consultant, creator or contractor managing leads, clients, projects, appointments, proposals, invoices and follow-ups.
3. **Tradesperson / field operator:** plumber or similar service professional managing enquiries, jobs, locations, estimates, schedules, technicians, customer communication and payment status.
4. **Small-business owner:** needs a simple operating environment spanning customers, staff, jobs, sales, money, documents and recurring processes.
5. **Founder / entrepreneur:** starts and validates ideas, forms ventures, researches markets, develops products, acquires customers and operates a growing business.
6. **Software developer / technical founder:** connects repositories, understands systems, plans and delegates engineering, tests, deploys and maintains software.
7. **Organisation administrator / team leader:** configures people, roles, teams, AI capabilities, access, operating policies and cross-team work.
8. **Human worker / collaborator:** receives assigned work, updates progress, communicates, uploads evidence and coordinates with AI and other people.

## 3. Core user outcomes

- Explain a goal or business need in natural language and get a useful, context-aware next step.
- Create a personal or organisational workspace without needing to understand SIDON's internal architecture.
- Establish a business or project with relevant structure, records, knowledge and workflows.
- See what needs attention today and what SIDON is doing in the background.
- Ask SIDON to research, prepare, organise, draft or execute bounded work.
- Delegate work to AI specialists and human collaborators with clear ownership and acceptance criteria.
- Receive proactive, evidence-backed suggestions rather than needing to prompt for every action.
- Discover and qualify potential customers or opportunities through permitted, privacy-respecting sources and connected services.
- Manage relevant customer and operational lifecycles, including enquiries, jobs, appointments, quotations, invoices, payments and follow-up.
- Know when work is complete, blocked, failed, awaiting approval or needs a human.
- Pause, redirect or revoke autonomous work and inspect what happened.
- Use SIDON across web, desktop and mobile without creating conflicting copies of the business or task state.

## 4. Product capability map — candidate domains

| Domain | Intended responsibility | Example capabilities | Discovery questions |
|---|---|---|---|
| Experience and identity | Entry, navigation, identity and context | onboarding, profile, workspace switcher, accessibility | Which client surfaces are required at launch? |
| Workspace and organisation | Organise people, work and business contexts | personal workspace, organisation, business, team, location, membership | Is a business always an organisation, or can a sole operator own one directly? |
| Conversational intelligence | Understand goals and coordinate assistance | chat, voice, intent, clarification, planning, summaries | What context must be shared or isolated? |
| Proactive intelligence | Identify what may need doing | recommendations, risk/deadline detection, opportunity alerts | What evidence and confidence are required? |
| AI workforce | Define and coordinate AI capabilities | agents, skills, tools, specialist roles, delegation | Are agents user-visible concepts or mostly hidden implementation details? |
| Human collaboration | Coordinate real people | memberships, assignments, handoffs, availability, evidence | Which employment-related capabilities are explicitly out of scope? |
| Execution and automation | Carry out durable work | tasks, workflows, schedules, retries, approvals, recovery | Which work runs locally versus in the cloud? |
| Knowledge and files | Store and retrieve organisational knowledge | Drive/files, documents, records, source citations, graph | Is file storage a central platform service for all modules? |
| Customer and relationship management | Manage external relationships | leads, customers, contacts, deals, interaction history | Which CRM workflows are universal vs industry-specific? |
| Sales and service operations | Run customer-facing work | estimates, quotes, jobs, bookings, appointments, service history | Which physical-world workflows are first-class? |
| Finance and payments | Track money and reconcile external provider events | quotes, invoices, payment links, transactions, refunds, expenses | What financial records are authoritative and who can change them? |
| Communication | Connect user, team, customer and SIDON | inbox, email, WhatsApp Business, SMS, push, voice | Which channels are launch-critical and legally available? |
| Opportunity discovery | Find and qualify potential work | public web research, directories, inbound leads, qualification | What sources and contact methods are compliant? |
| Insights and reporting | Explain performance and next actions | metrics, forecasts, cash flow, workload, conversion | What is the smallest useful reporting model? |
| Integrations | Connect external systems | calendar, email, payment providers, GitHub, accounting | Which integration permissions and scopes are required? |
| Governance and trust | Control authority and accountability | roles, permissions, budgets, approval, audit, pause/revoke | Which actions always require human approval? |
| Platform and runtime | Provide dependable cross-platform execution | web, Tauri desktop, Android, cloud/local, offline/sync | Which capabilities must work when devices are offline? |
| Platform administration | Operate the SIDON service | tenants, support, billing, usage, incidents, service health | Which controls are needed for a public product from day one? |

## 5. Cross-cutting product requirements

### 5.1 Context and workspace model
- Users can have a personal workspace, create or join organisations, and operate one or more businesses/projects.
- A user can belong to multiple organisations and have different roles in each.
- Context must be explicit in conversation, navigation, notifications, assignments and runtime authorization.
- Data is isolated by workspace/organisation/business/project according to declared policy; no cross-tenant or cross-business inference by accident.
- The data model must not assume every user is a founder or every workspace contains software ventures.

### 5.2 Human and AI collaboration
- People and AI agents can participate in work with distinct identity types and authority.
- Human assignment, responsibility, availability and completion evidence are first-class where the workflow requires real-world action.
- AI agents cannot impersonate a person, claim to have performed physical work or self-approve reserved actions.
- Employment, hiring, compensation, discipline and staff-performance decisions are not implied product capabilities; their inclusion would require a separate product and legal review.

### 5.3 Proactive recommendations
- Suggestions are grounded in authorised data, sources and observable events.
- Each recommendation explains why it is relevant, what evidence supports it, expected benefit, uncertainty and suggested next step.
- Users can accept, dismiss, snooze, modify or turn off a recommendation.
- SIDON distinguishes a recommendation from an approved action and from a completed outcome.
- Recommendation quality and unwanted interruption must be measured.

### 5.4 Autopilot and background work
- Users can delegate defined goals and grant bounded authority to specific categories of work.
- Durable workflows continue when the desktop window is closed, provided the required cloud or supervised local runtime is available.
- Work has status, ownership, progress events, deadlines, retries, cancellation, recovery and final evidence.
- Local-only tasks are queued or paused while their required device is unavailable; SIDON must not imply they ran remotely.
- Users can pause one task, a workflow, an integration or all autonomous execution.
- Notifications report actual state transitions and never substitute for durable in-app history.

### 5.5 Customer acquisition and communications
- SIDON may discover potential customers from permitted public sources and connected systems.
- Discovery does not automatically authorize outreach. Contact methods, consent, opt-out, source terms, privacy law, anti-spam requirements and platform policies must be respected.
- Qualification and proposed outreach should preserve source/provenance and explain relevance.
- Sending external communications is separately permissioned and approval-controlled according to user policy and jurisdiction.
- Replies are captured only through authorised connected channels and are linked to the relevant person, lead, deal or customer record.

### 5.6 Commercial workflows and money
- Quotes, invoices, payment requests, transactions and refunds are distinct records with explicit state transitions.
- A model response, uploaded screenshot or customer statement is not proof that payment settled.
- Payment status is reconciled from authenticated provider events or authoritative provider queries.
- Transfers, refunds, bank-detail changes, new financial liabilities, purchases and high-impact spending require explicit authorisation.
- Currency, tax, jurisdiction, accounting treatment and provider coverage are discovery requirements, not assumptions.

### 5.7 Files and knowledge
- Files and records should be reusable across modules through shared references rather than duplicated stores.
- File access is permissioned and scoped; provenance, versions, retention and deletion must be defined.
- Knowledge extracted from files, conversations and external sources remains distinguishable from verified facts and human decisions.

### 5.8 Cross-platform experience
- Web, desktop and mobile share identity, domain contracts, permissions, workflows and durable records.
- Each client has platform-appropriate navigation and capability availability.
- Offline behaviour is explicit: users can see cached data, create permitted local drafts and understand sync state.
- Background execution is not assumed to be equally available on all platforms, especially mobile.
- Notifications and approval actions must use the same trusted authorization path as in-app actions.

## 6. Initial end-to-end journeys to design

1. First visit → account creation → personal workspace → describe goal → workspace setup.
2. Create a business → profile and operating context → relevant modules and records.
3. Add human collaborator → invite → assign role and scope → accept → assign work.
4. Enable AI capability → explain authority → choose autonomy policy → test → activate.
5. New customer enquiry → capture → qualify → follow up → convert.
6. Discover a prospect → source evidence → assess fit → prepare outreach → approval → send → manage reply.
7. Service request → clarify → estimate → approval → schedule → assign worker → perform job → evidence → invoice → reconcile payment.
8. Founder idea → research → feasibility → customer validation → decision → venture/project setup.
9. Developer repository → bounded scan → project map → plan → approved change → tests → review → release.
10. Background autopilot → schedule → execute → pause/approval/blocker → resume → verify → notify.
11. Proactive insight → explain evidence → user action or delegated task → outcome feedback.
12. Approval and emergency stop → inspect exact action → approve/reject/revoke → audit.

## 7. Non-functional requirements to quantify

- Availability, durability and recovery objectives for cloud and local work.
- Maximum acceptable task-start latency, notification delay and event delivery delay.
- Data isolation and authorization test coverage.
- Backup, restore, export, deletion and retention guarantees.
- Encryption, credential storage and device trust.
- Cost per active workspace, user, workflow and AI operation.
- Offline duration and sync conflict behaviour.
- Supported OS/browser/device matrix.
- Accessibility and localization expectations.
- Performance on low-memory Android devices and modest desktop hardware.
- Audit completeness and traceability for every consequential side effect.

## 8. Platform and design constraints to carry into architecture research

- Native desktop and Android application shells should use Tauri 2. Do not introduce Capacitor or retain Capacitor-based native wrappers.
- Next.js is the preferred shared web application candidate, but must be assessed against the existing React/Vite code, static-export constraints, Tauri webview builds, routing and the separate backend API.
- The preferred UI foundations are Tailwind CSS, shadcn components using Base UI rather than Radix, Hugeicons and Sora typography. Verify current compatibility and accessibility before standardising.
- These preferences constrain the option space; they do not remove the need for platform capability tests or a documented ADR.

## 9. Explicitly open product decisions

- Public launch audience and first validated persona/use case.
- Whether SIDON begins with personal workspace, business workspace or both in one onboarding.
- Initial industry verticals and first real business workflows.
- Human workforce scope: assignment/collaboration versus HR/attendance/payroll (default discovery boundary is collaboration, not HR).
- Which customer-acquisition sources and communication channels are permitted and launch-critical.
- Payment-provider, currency, tax and jurisdiction requirements.
- Which features are included in the initial public product versus later plans.
- Data ownership and migration for sole proprietors, multiple businesses and organisations.
- Cross-platform launch order and offline guarantees.
- Pricing, metering, support and service commitments.
