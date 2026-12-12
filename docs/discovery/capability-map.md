# SIDON Product Capability Map

**Status:** Discovery baseline — proposed capability taxonomy, not an approved delivery commitment  
**Branch:** `discovery/capability-map`  
**Purpose:** establish one traceable map from SIDON's product outcomes to capabilities, current repository evidence, dependencies, priorities and acceptance criteria.

> **Important:** This document describes the target product and records current-state evidence separately. A capability marked `Partial`, `Implemented (not end-to-end verified)` or `Unknown` must not be presented as production-ready. The status snapshot reflects the source-level discovery already recorded in [repository-audit.md](repository-audit.md) and [source-level-runtime-trace.md](source-level-runtime-trace.md); it is not a fresh build or runtime test.

## 1. Product definition

SIDON is a general-purpose AI co-founder and operating environment for individuals and organisations. It helps a person understand what matters, organise the context and people needed to do the work, delegate bounded responsibilities to AI and humans, carry work through durable execution, and verify outcomes.

SIDON is not simply a chatbot, CRM, agent marketplace, workflow builder or collection of dashboards. Its defining loop is:

**Understand → Recommend → Plan → Authorise → Execute → Verify → Notify → Learn**

A user should be able to begin with an ordinary-language goal and progressively gain the structure needed to accomplish it. The product should expose complexity when useful without requiring every user to understand agents, departments, workflows or infrastructure.

### Product principles

1. **Outcome-first:** organise around the user's work and outcomes, not SIDON's internal technical concepts.
2. **Universal foundation, adaptable workflows:** one coherent platform supports personal work, professional services, trades, small businesses, ventures and organisations.
3. **Conversation plus structure:** chat and voice are important entry points; records, queues, calendars, timelines and dashboards make work inspectable.
4. **Proactive, not intrusive:** recommendations must be relevant, evidence-backed, explainable and controllable.
5. **Human and AI workforce:** people and AI capabilities collaborate, with distinct identities and authority.
6. **Autonomy is bounded:** every side effect is authorised by policy at the action boundary, not merely by a broad autonomy setting.
7. **Durable execution:** accepted work has an owner, lifecycle, progress, recovery and verifiable result.
8. **Trust by design:** tenant isolation, privacy, provenance, approval, audit, budgets, pause and revocation are foundational.
9. **Cloud and device complement one another:** cloud execution supports continuity; local execution provides scoped device capabilities and offline work.
10. **Progressive complexity:** simple defaults first; advanced controls remain available when the user's needs justify them.

## 2. Status and priority vocabulary

### Current-state status

| Status | Meaning |
|---|---|
| `Source-inspected` | Relevant implementation or documentation was inspected in the earlier source audit. |
| `Partial` | Some supporting contracts, stores, screens or infrastructure exist, but the end-to-end capability is incomplete or not connected. |
| `Implemented — not end-to-end verified` | Code was identified, but no complete production journey or runtime verification is claimed. |
| `Designed` | A target design or requirement exists; this is not evidence of implementation. |
| `Not established` | The earlier audit did not establish the capability. This is not a claim that no related code exists anywhere. |
| `Unknown` | More repository inspection or a test is required before making a claim. |

### Delivery priority

- **P0 — Foundation / first usable public release:** required to safely onboard users and deliver a coherent, trustworthy first outcome.
- **P1 — Core operating capability:** important for repeat use and broader operational value after the foundation.
- **P2 — Expansion:** valuable capability that should be designed for, but does not block the first coherent release.

Priority is a proposed sequencing aid, not a promise that all P0 capabilities ship simultaneously. Dependencies and validation may change the order.

## 3. Target user groups and jobs

| Persona | Main job to be done | First meaningful outcome |
|---|---|---|
| Individual operator | Turn goals, commitments and recurring responsibilities into manageable work | A personal workspace with a useful plan, tasks and reminders |
| Freelancer / consultant | Win clients and deliver paid work reliably | A lead becomes a scoped proposal/project with follow-up and payment tracking |
| Tradesperson / field operator | Convert enquiries into scheduled, completed and paid jobs | A customer request becomes a confirmed job with schedule, assignment and invoice |
| Small-business owner | Coordinate customers, staff, daily operations and money | A clear daily operating view and a customer workflow that reaches a verified outcome |
| Founder / entrepreneur | Validate an idea, build a product and acquire customers | An evidence-backed opportunity assessment and an actionable venture plan |
| Developer / technical founder | Understand and improve software systems safely | A repository/project map and an approved, tested engineering change |
| Organisation administrator | Configure a secure workspace and coordinate people and AI | A governed workspace with roles, work ownership and auditability |
| Human collaborator | Receive and complete assigned work with the right context | A clear assignment, due date, communication channel and completion evidence |

These are hypotheses for discovery, not validated market segments. Launch prioritisation still requires user interviews and evidence.

## 4. Capability map

The following table is the canonical index. Detailed acceptance criteria and dependencies follow in section 5.

| ID | Capability domain | User-facing outcome | Priority | Current repository status snapshot |
|---|---|---|---|---|
| CAP-01 | Identity, account and access | A person securely joins, signs in and controls their account | P0 | Partial; local identity/session foundations inspected, public SaaS lifecycle not established |
| CAP-02 | Workspace and organisation context | Work is organised in personal and shared contexts | P0 | Partial; founder/organisation/venture model exists, general workspace model needs validation |
| CAP-03 | Onboarding and setup | SIDON understands the user and configures a useful starting environment | P0 | Designed in discovery; first-run flow diagram is a draft |
| CAP-04 | Conversational intelligence | Users can explain goals and work with SIDON through chat/voice | P0 | Partial; model gateway and conversation context inspected; broader orchestration not connected |
| CAP-05 | Context, memory and knowledge | SIDON retrieves the right scoped context with provenance | P0 | Partial/unknown by sub-capability; current context is founder/software-venture oriented |
| CAP-06 | Work, tasks and projects | People can organise, assign, track and complete work | P0 | Partial; task store and domain contracts inspected, full execution lifecycle not established |
| CAP-07 | AI workforce and skills | Users can delegate bounded work to specialist AI capabilities | P0 | Partial; assignment proposals/events and run contracts exist, full run lifecycle not established |
| CAP-08 | Human collaboration | People can join, receive work and coordinate with AI | P1 | Partial/unknown; human actor concepts exist, public invitations and full collaboration lifecycle not established |
| CAP-09 | Planning and orchestration | Multi-step work continues reliably through waits, retries and recovery | P0 | Not established end-to-end; task foundations exist, durable workflow engine remains an open design |
| CAP-10 | Tool and integration execution | SIDON can use connected services within authorised scopes | P0 | Partial/unknown; provider/model integration exists; central side-effect tool broker not established |
| CAP-11 | Autonomy and governance | Users control what SIDON may observe, decide, execute and spend | P0 | Partial; policy/approval/budget stores inspected, complete runtime enforcement path not established |
| CAP-12 | Proactive intelligence | SIDON surfaces useful opportunities, risks and next actions | P1 | Designed; proactive signal-to-recommendation lifecycle not established |
| CAP-13 | Opportunity discovery and acquisition | Users find, qualify and responsibly engage prospective customers | P1 | Designed; sources, provenance, consent and outreach controls need full design |
| CAP-14 | Customer and relationship management | Leads and customers have a consistent history and lifecycle | P1 | Not established as a complete general-purpose capability |
| CAP-15 | Sales, service and delivery operations | Quotes, appointments, jobs and delivery work move to completion | P1 | Designed; end-to-end operational lifecycle not established |
| CAP-16 | Finance, invoices and payment reconciliation | Users track obligations and verified payment outcomes | P1 | Designed; authoritative provider reconciliation not established |
| CAP-17 | Communication and notifications | Users and customers receive the right update at the right time | P0 for in-app; P1 for external channels | Partial/unknown; unified notification lifecycle not established |
| CAP-18 | Files and shared knowledge repository | All modules use one governed file and document foundation | P0 | Unknown/partial; needs deeper source audit and canonical storage decision |
| CAP-19 | Search, insights and reporting | Users can find records and understand performance | P1 | Unknown; needs screen, route and query audit |
| CAP-20 | Cross-platform clients and offline | Web, desktop and mobile provide coherent access | P0 | Partial; React/Vite + Tauri 2 desktop foundation inspected; public web and Android readiness unknown |
| CAP-21 | Platform administration and commercial operations | SIDON can safely operate as a public service | P0 | Not established in the reviewed source paths |
| CAP-22 | Security, privacy and operational resilience | Users can trust data handling and recover from failures | P0 | Partial; local credential/policy foundations exist, public SaaS controls and end-to-end enforcement not established |

## 5. Capability specifications

### CAP-01 — Identity, account and access

**Outcome:** a person can create, secure, recover and control their SIDON account.

**Scope**
- Public registration, sign-in, sign-out and session lifecycle.
- Email verification and secure account recovery.
- MFA/passkeys and step-up authentication where risk requires it.
- Device registration, session visibility and revocation.
- Service identities for AI workers and integrations, distinct from human identities.
- Account export, closure and deletion workflows.
- Abuse prevention, rate limits and suspicious-session controls.

**Acceptance criteria**
- A new user can register and recover access without founder intervention.
- Revoking a session or device prevents subsequent authorised requests from that credential.
- Human, AI-worker, integration and system actors are distinguishable in audit records.
- Authentication never substitutes for resource-level authorisation.
- Sensitive actions can require recent or stronger authentication.

**Dependencies:** CAP-02, CAP-11, CAP-22.  
**Current state:** Partial. Earlier source audit found local human/session identity foundations and founder-centric actor types; public self-service signup, invitations, recovery, MFA/passkeys and full account lifecycle were not established.

### CAP-02 — Workspace and organisation context

**Outcome:** a user can organise personal and shared work without data or authority leaking between contexts.

**Scope**
- Personal workspace.
- Organisation/workspace membership and lifecycle.
- Business, team, location, project and client contexts as appropriate.
- Multiple memberships and context switching.
- Resource ownership, sharing and explicit scope inheritance.
- Workspace-level settings, plans and policies.
- Clear distinction between a legal organisation, a workspace container and a business operating context.

**Acceptance criteria**
- A user can participate in multiple workspaces with different roles.
- Every resource has an explicit owner and access scope.
- Switching context changes available records and authority.
- Cross-workspace access requires an explicit grant and is audited.
- The model supports a sole operator without forcing a fictitious department or venture hierarchy.

**Dependencies:** CAP-01, CAP-11, CAP-22.  
**Current state:** Partial. Existing organisation/venture structures and founder-local creation were inspected; the general-purpose personal/shared workspace model is not yet agreed.

### CAP-03 — Onboarding and setup

**Outcome:** a new user reaches a useful first result without needing to configure SIDON's internals.

**Scope**
- Explain what the user wants to accomplish.
- Detect likely user type and work context without locking the user into a persona.
- Ask only necessary clarifying questions.
- Recommend a workspace type and initial capabilities.
- Connect or defer integrations with clear permission explanations.
- Create a first goal, project, task or operating workflow.
- Provide sample/demo data only when clearly labelled and removable.

**Acceptance criteria**
- A user can skip optional setup and still reach the product.
- SIDON explains why it requests sensitive data or integration access.
- The user confirms consequential workspace creation and initial automation.
- Setup progress is resumable across devices.
- The user can revise their business type, goals and enabled capabilities later.

**Dependencies:** CAP-01, CAP-02, CAP-04, CAP-11.  
**Current state:** Designed in discovery; UF-01 is a draft flow, not an implemented or usability-tested journey.

### CAP-04 — Conversational intelligence

**Outcome:** users can ask, explain, clarify and direct work in natural language or voice.

**Scope**
- Chat and voice input/output.
- Intent and entity extraction with uncertainty.
- Clarifying questions and confirmation summaries.
- Context-aware planning and answer generation.
- Conversation history, handoff and resumable sessions.
- Model selection/provider routing behind a stable interface.
- Explicit distinction between advice, proposal, authorised command and completed action.

**Acceptance criteria**
- Ambiguous or high-impact requests are clarified before execution.
- The assistant states what it knows, what it assumes and what it cannot verify.
- A conversational promise does not create a false record of execution.
- Tool calls use the same permission and audit path regardless of whether initiated by chat, voice or UI.
- Users can inspect and correct important extracted facts.

**Dependencies:** CAP-01, CAP-02, CAP-05, CAP-07, CAP-11.  
**Current state:** Partial. The source audit found a model gateway for Ollama and NVIDIA NIM and founder/software-venture context injection. This is not evidence of a complete agent harness or workflow executor.

### CAP-05 — Context, memory and knowledge

**Outcome:** SIDON can retrieve relevant information with correct scope, freshness and provenance.

**Scope**
- User preferences and workspace context.
- Structured records and project knowledge.
- Conversation summaries and decisions.
- Source references, citations, confidence and freshness.
- Knowledge extraction from authorised files and integrations.
- Search across structured and unstructured content.
- User correction, retention, export and deletion.
- Isolation across users, workspaces and organisations.

**Acceptance criteria**
- Every retrieved item has a known source and scope.
- Unverified model inferences are not stored as confirmed facts.
- Users can inspect and correct important remembered context.
- Deleted or revoked content is excluded from future retrieval according to retention policy.
- Retrieval tests prove that one tenant cannot retrieve another tenant's data.

**Dependencies:** CAP-01, CAP-02, CAP-18, CAP-19, CAP-22.  
**Current state:** Partial/unknown by sub-capability. The existing context injection is founder and software-venture specific. A complete tenant-scoped knowledge architecture needs design and source verification.

### CAP-06 — Work, tasks and projects

**Outcome:** work is represented as owned, trackable items with clear completion criteria.

**Scope**
- Goals, projects, tasks, subtasks and milestones.
- Assignment to humans or AI workers.
- Priority, due dates, dependencies and status.
- Acceptance criteria, evidence and comments.
- Blocked, waiting, cancelled and failed states.
- Activity timeline and ownership history.
- Templates for common work patterns.

**Acceptance criteria**
- Every active item has an owner, status and defined next action.
- Status changes are validated and auditable.
- Completion requires the defined evidence or acceptance rule.
- Work can be reassigned without losing history.
- Users can cancel work and see whether external side effects already occurred.

**Dependencies:** CAP-02, CAP-07, CAP-08, CAP-09, CAP-11.  
**Current state:** Partial. Task storage and domain contracts exist; the earlier source audit did not establish a complete persisted task execution lifecycle.

### CAP-07 — AI workforce and skills

**Outcome:** users can delegate appropriate work to AI capabilities with transparent responsibility and limits.

**Scope**
- Agent/worker identity and lifecycle.
- Reusable skills, instructions, tools and capability declarations.
- Assignment proposals, approval and delegation.
- Run records, state transitions, progress and output artifacts.
- Specialist collaboration and handoffs.
- Model/provider selection and capability requirements.
- Per-run budgets, context boundaries, cancellation and evaluation.
- Versioning and reproducibility.

**Acceptance criteria**
- Every run has a durable record, actor, workspace scope, objective, inputs, policy context and status.
- A worker can only invoke tools granted to that run and principal.
- Outputs are linked to sources and artifacts.
- A run cannot approve its own restricted action or elevate its authority.
- Users can inspect, stop and review delegated work.

**Dependencies:** CAP-04, CAP-05, CAP-06, CAP-09, CAP-10, CAP-11.  
**Current state:** Partial. Assignment proposals/events and run contracts/transition guards were identified. The earlier audit did not find a complete persisted run store, worker orchestration, tool execution and independent verification lifecycle.

### CAP-08 — Human collaboration

**Outcome:** people can collaborate with SIDON and AI workers on real work.

**Scope**
- Invitations, membership acceptance and removal.
- Roles and resource-level access.
- Assignment, handoff, comments and mentions.
- Availability and working preferences where needed.
- Evidence uploads and completion confirmation.
- Notifications and escalation.
- External customer/collaborator access with restricted scope.

**Acceptance criteria**
- Invitations are time-limited, revocable and scoped.
- A collaborator sees only resources granted to them.
- Human and AI actions are distinguishable in history.
- Physical-world work can require human evidence or confirmation.
- Removal revokes access and relevant credentials.

**Dependencies:** CAP-01, CAP-02, CAP-06, CAP-11, CAP-17, CAP-18.  
**Current state:** Partial/unknown. Human actor concepts exist; full public invitations and collaborator lifecycle were not established in the reviewed source paths.

### CAP-09 — Planning and orchestration

**Outcome:** multi-step work can run reliably, wait for people/events, recover from failure and report its actual state.

**Scope**
- Plan decomposition and dependency graph.
- Durable workflow instances and step history.
- Schedules, timers and external event waits.
- Human approval waits and expiry.
- Retries, backoff, leases and idempotency.
- Cancellation, pause, resume and compensation.
- Worker recovery, dead-letter/exception handling and workflow versioning.
- Cloud/local placement and device availability.
- Execution trace and operational controls.

**Acceptance criteria**
- A process survives worker restart without losing authoritative state.
- Duplicate events do not duplicate external side effects.
- Approval and timeout paths are deterministic and auditable.
- A cancelled workflow stops future steps and reports already-completed effects.
- The system distinguishes cloud-executable work from device-bound work.
- Operators can inspect stuck and failed workflows without reading raw model transcripts.

**Dependencies:** CAP-06, CAP-07, CAP-10, CAP-11, CAP-17, CAP-20, CAP-22.  
**Current state:** Not established end-to-end. Durable orchestration engine selection remains open; task and assignment foundations are not a substitute for this capability.

### CAP-10 — Tool and integration execution

**Outcome:** SIDON can use external systems and local device capabilities safely.

**Scope**
- Provider-neutral integration contracts and connection lifecycle.
- OAuth/API credentials, scopes, rotation and revocation.
- Central tool broker and server-side policy checks.
- Sandboxed execution for untrusted code and documents.
- Web research and permitted source retrieval.
- Calendar, email, messaging, payments, storage, GitHub and other connectors.
- Webhook verification, replay protection and idempotency.
- Integration health, rate limits and usage visibility.

**Acceptance criteria**
- Credentials are never exposed to model context or client logs.
- Every tool invocation has an authenticated principal, resource scope and policy decision.
- External callbacks are authenticated and replay-safe.
- Users can revoke a connector and prevent new use immediately.
- Tool outputs are treated as untrusted input and cannot override system policy.

**Dependencies:** CAP-01, CAP-02, CAP-09, CAP-11, CAP-22.  
**Current state:** Partial/unknown. Model-provider connectivity and native credential storage were inspected; a general side-effect tool broker and complete integration lifecycle were not established.

### CAP-11 — Autonomy and governance

**Outcome:** users can understand and control what SIDON is allowed to do.

**Scope**
- Autonomy modes: Assisted, Delegated, Autopilot and advanced governed autonomy.
- Action-level risk classification and policy evaluation.
- Resource, channel, time, amount and frequency boundaries.
- Approval requests, approver identity, expiry and rejection.
- Budgets, reservations, usage limits and spending controls.
- Audit log and decision rationale.
- Pause task/workflow/integration/workspace/all execution.
- Emergency stop and revocation.
- Policy simulation and explainability.

**Acceptance criteria**
- Every side effect is checked at execution time against current policy.
- A broad autonomy mode never overrides a more restrictive action rule.
- Approval is bound to a specific action, payload, scope, expiry and approver.
- Revoked authority is enforced before the next side effect.
- Budget reservation and settlement are atomic or safely reconciled.
- Audit records are append-only or tamper-evident and include denied attempts.
- Emergency stop has a tested path that does not depend on the AI model.

**Dependencies:** CAP-01, CAP-02, CAP-07, CAP-09, CAP-10, CAP-22.  
**Current state:** Partial. Policy, approval and budget stores/events were found, but the earlier router trace did not establish a complete policy decision and tool-broker enforcement path. Persistence alone is not proof of enforcement.

### CAP-12 — Proactive intelligence

**Outcome:** SIDON notices relevant opportunities, risks and priorities and explains why they matter.

**Scope**
- Signal ingestion from authorised records, events and integrations.
- Opportunity, deadline, anomaly and risk detection.
- Relevance ranking, confidence and expected impact.
- Recommendation explanations and source evidence.
- Accept, dismiss, snooze, edit and disable controls.
- Feedback and outcome measurement.
- Quiet hours, frequency limits and notification fatigue controls.

**Acceptance criteria**
- Every recommendation explains its evidence, uncertainty and suggested next step.
- Recommendations do not silently execute actions.
- Users can correct bad signals and control frequency.
- The system measures usefulness, dismissal and downstream outcomes.
- Recommendations respect workspace permissions and data scopes.

**Dependencies:** CAP-05, CAP-06, CAP-14, CAP-16, CAP-19, CAP-17, CAP-22.  
**Current state:** Designed; a complete proactive signal and feedback pipeline is not established.

### CAP-13 — Opportunity discovery and acquisition

**Outcome:** users can identify and qualify potential work through permitted sources and authorised channels.

**Scope**
- Discovery from user-provided sources, public sources and connected services.
- Source provenance, timestamps, terms and data minimisation.
- Qualification against user-defined customer profiles.
- Deduplication and confidence.
- Draft outreach and follow-up plans.
- Consent, lawful basis, opt-out and suppression controls.
- Human approval or explicit pre-authorisation for sending.
- Reply capture through authorised connected channels.

**Acceptance criteria**
- Discovery and outreach are separate permissions.
- Each prospect retains source and provenance.
- No indiscriminate scraping, spam or unauthorised messaging.
- Opt-outs and suppression lists block future outreach.
- User can review recipient, channel, content and timing before send when approval is required.
- Replies are linked to the correct contact and conversation.

**Dependencies:** CAP-10, CAP-11, CAP-14, CAP-17, CAP-22.  
**Current state:** Designed; no complete compliant discovery-to-conversion workflow is established.

### CAP-14 — Customer and relationship management

**Outcome:** users can maintain an accurate, useful history of leads, contacts and customers.

**Scope**
- Leads, people, organisations and customer accounts.
- Contact details, consent and communication preferences.
- Relationship stage, source, owner and tags.
- Interaction timeline and notes.
- Qualification, conversion, merge and archive.
- Customer-specific projects, jobs, quotes and invoices.
- Data import/export and deduplication.

**Acceptance criteria**
- A contact has a clear workspace owner and source.
- Consent and contact preferences are visible at the point of communication.
- Duplicate records can be reconciled without losing history.
- Customer data is not shared across tenants without explicit authority.
- A user can export and delete records subject to legal retention requirements.

**Dependencies:** CAP-02, CAP-05, CAP-10, CAP-13, CAP-17, CAP-22.  
**Current state:** Not established as a complete general-purpose CRM capability in the reviewed source audit.

### CAP-15 — Sales, service and delivery operations

**Outcome:** customer-facing work moves from enquiry to delivery and completion.

**Scope**
- Enquiry intake and qualification.
- Estimates, quotations and proposals.
- Approval, booking and appointment scheduling.
- Jobs, service orders, assignments and milestones.
- Human worker dispatch and customer updates.
- Work evidence, sign-off and completion.
- Service history, cancellations and rescheduling.
- Configurable workflows for different industries.

**Acceptance criteria**
- A quote has explicit version, validity and acceptance state.
- A booking cannot be double-assigned without an explicit conflict override.
- Job completion follows defined evidence/sign-off rules.
- Customers receive accurate status updates through authorised channels.
- Cancellation and rescheduling preserve the audit history.

**Dependencies:** CAP-06, CAP-08, CAP-14, CAP-16, CAP-17, CAP-18.  
**Current state:** Designed; complete industry-agnostic operational records and lifecycle are not established.

### CAP-16 — Finance, invoices and payment reconciliation

**Outcome:** users can track what is owed, what is paid and what remains unresolved.

**Scope**
- Estimates, accepted quotes, invoices and credit notes.
- Payment requests and provider checkout sessions.
- Provider events, signature verification and transaction reconciliation.
- Partial payments, fees, refunds and disputes.
- Expenses and cash-flow views where supported.
- Currency, tax and jurisdiction configuration.
- Export and accounting integration.

**Acceptance criteria**
- Invoice and payment records have separate lifecycles.
- A redirect, screenshot, model statement or customer claim never marks an invoice paid.
- Provider event signatures and transaction details are verified server-side.
- Duplicate and out-of-order events are handled idempotently.
- Refunds, transfers, bank-detail changes and new liabilities require explicit authority.
- Reconciliation discrepancies are visible and actionable.

**Dependencies:** CAP-10, CAP-11, CAP-14, CAP-15, CAP-17, CAP-22.  
**Current state:** Designed; authoritative provider reconciliation and accounting boundaries are not established. Ghana-first provider evaluation remains open.

### CAP-17 — Communication and notifications

**Outcome:** users, collaborators and customers receive relevant and truthful updates.

**Scope**
- In-app activity and notification centre.
- Push, desktop and email notifications.
- SMS and official WhatsApp Business integration where authorised.
- User preferences, quiet hours and urgency levels.
- Approval requests and escalation.
- Delivery, failure and retry state.
- Deep links to the relevant task, record or approval.
- Customer communication history.

**Acceptance criteria**
- Notifications are generated from durable domain events, not only transient model text.
- A notification reports the actual state and does not claim unverified completion/payment.
- Users can control channel and frequency.
- Failed delivery is visible and retryable where appropriate.
- Approval links re-authenticate and re-check current policy.

**Dependencies:** CAP-01, CAP-06, CAP-09, CAP-11, CAP-17, CAP-20.  
**Current state:** Unified notification lifecycle not established in the earlier reviewed paths; verify existing UI/runtime routes before designing implementation.

### CAP-18 — Files and shared knowledge repository

**Outcome:** files are stored once and referenced consistently by every SIDON capability.

**Scope**
- Upload, download, preview and organisation.
- Folders, metadata, tags and shared references.
- Access scopes, versioning and activity history.
- Search, extraction and source provenance.
- Retention, export, deletion and legal hold where applicable.
- Malware/content scanning and safe preview.
- Local cache and offline access rules.

**Acceptance criteria**
- A file has one canonical identity and can be referenced by multiple records.
- Access checks apply consistently to preview, download, extraction and AI retrieval.
- File versions and source metadata are traceable.
- Deletion and retention policy propagates to derived indexes and caches.
- Large uploads and interrupted transfers recover safely.

**Dependencies:** CAP-01, CAP-02, CAP-05, CAP-10, CAP-22.  
**Current state:** Unknown/partial pending a deeper file-store and access-control audit. Do not assume an existing file subsystem is complete or replace it without inspection.

### CAP-19 — Search, insights and reporting

**Outcome:** users can find information and understand what is happening in their work.

**Scope**
- Global and scoped search.
- Filters, saved views and recent items.
- Operational dashboards and workload views.
- Customer, project, sales and financial reporting.
- Trends, forecast assumptions and source traceability.
- Export and scheduled reports.
- Explainable AI summaries over authorised records.

**Acceptance criteria**
- Search respects the same access policy as direct record access.
- Metrics define their source, time window and calculation.
- Forecasts distinguish actuals from estimates.
- Reports can be exported with scope and timestamp.
- AI summaries link to source records and state uncertainty.

**Dependencies:** CAP-02, CAP-05, CAP-14, CAP-15, CAP-16, CAP-22.  
**Current state:** Unknown pending screen, query and reporting source audit.

### CAP-20 — Cross-platform clients and offline

**Outcome:** SIDON works coherently on web, desktop and mobile, with clear capability boundaries.

**Scope**
- Public web client.
- Tauri 2 desktop client.
- Tauri 2 Android client.
- Shared domain contracts and design system.
- Authentication, device registration and deep links.
- Local data cache and offline drafts.
- Sync, conflict resolution and reconnect.
- Native notifications, secure storage, audio and file access.
- Explicit device-bound versus cloud-executable task placement.

**Acceptance criteria**
- One domain action has consistent permission and state semantics across clients.
- Offline actions are queued locally and clearly marked pending sync.
- Conflicts are resolved according to documented rules, never silently overwritten.
- Cloud workflows continue when the app closes if their required capabilities are cloud-hosted.
- Device-bound work reports waiting/interrupted when the device is unavailable.
- Android background restrictions are handled without promising permanent background execution.
- No Capacitor dependency is introduced; native shell direction is Tauri 2.

**Dependencies:** CAP-01, CAP-02, CAP-06, CAP-09, CAP-11, CAP-17, CAP-22.  
**Current state:** Partial. Current desktop source uses React/Vite and Tauri 2. The Next.js shared-client preference, Android readiness, public web experience and robust offline sync remain to be validated.

### CAP-21 — Platform administration and commercial operations

**Outcome:** SIDON can operate as a secure, sustainable public service.

**Scope**
- Tenant and subscription lifecycle.
- Plans, entitlements, usage and metering.
- Billing, payment collection and plan changes.
- Support tooling with controlled, audited access.
- Abuse detection, rate limits and quotas.
- Service status, incident management and feature flags.
- Data export, tenant closure and retention.
- Model/integration cost controls and provider health.

**Acceptance criteria**
- Tenant support access is least-privilege, time-limited and audited.
- Usage limits are enforced server-side.
- A tenant can export its data and close its account.
- Service operators can diagnose failures without unrestricted customer data access.
- Billing state and entitlement state are reconciled from authoritative events.
- Cost and abuse controls prevent one tenant from exhausting shared resources.

**Dependencies:** CAP-01, CAP-02, CAP-10, CAP-11, CAP-16, CAP-22.  
**Current state:** Not established in the reviewed source paths; public-service readiness needs dedicated design.

### CAP-22 — Security, privacy and operational resilience

**Outcome:** SIDON protects data and authority and can detect, contain and recover from failures.

**Scope**
- Threat modelling and secure-by-default architecture.
- Tenant isolation across database, object storage, search, logs, queues, model context and execution.
- Encryption in transit and at rest; secure secret storage.
- Least privilege, service identity and credential rotation.
- Audit, traceability and incident response.
- Backups, restore drills, disaster recovery and data portability.
- Privacy controls, retention and deletion.
- Secure software supply chain and dependency management.
- Rate limits, abuse controls and security testing.

**Acceptance criteria**
- Tenant-isolation tests cover every storage and execution boundary.
- No model or agent can bypass the policy/tool execution boundary.
- Secrets are not committed, logged or placed in prompts.
- Backups are restorable and recovery objectives are documented.
- Security events and privileged access are auditable.
- Data export/deletion includes derived data and documented retention exceptions.
- A tested emergency stop can suspend autonomous side effects.

**Dependencies:** foundational to all capabilities.  
**Current state:** Partial. Existing local credential, policy and control foundations were inspected; end-to-end public SaaS security and enforcement are not established.

## 6. Cross-capability lifecycle contracts

These lifecycle rules should be shared rather than reimplemented differently by each module.

### Work item lifecycle

`Draft → Ready → Queued → Running → Waiting → Completed`

Alternate states: `Blocked`, `Failed`, `Cancelled`, `Expired`, `NeedsReview`.

- State transitions are validated by domain rules.
- `Waiting` must identify what event, person, device or approval is awaited.
- `Completed` requires acceptance evidence.
- Retrying a failed step must not duplicate an external side effect.
- Cancellation records what has already happened and what could not be reversed.

### Delegation lifecycle

`Proposed → Approved/Rejected → Assigned → Running → Review → Accepted/Returned`

- Assignment approval is not the same as approval of every future side effect.
- Worker identity and authority are scoped to the assignment.
- Human review can be required for quality or risk.
- Returned work retains prior output and feedback.

### Recommendation lifecycle

`Detected → Ranked → Presented → Accepted/Dismissed/Snoozed → Actioned → OutcomeRecorded`

- A recommendation is not an instruction.
- Acceptance may create a plan or approval request; it does not automatically authorise high-risk execution.
- Feedback is retained with scope and provenance.

### Financial lifecycle

Quotes, invoices, payment requests, provider transactions and refunds are separate entities with distinct states. Provider confirmation and reconciliation are authoritative for payment status. Model text and client-side redirects are not.

### Approval lifecycle

`Requested → Approved/Rejected/Expired/Revoked → Executed/NotExecuted → Verified`

Approval is bound to the exact action payload, target, amount/scope, actor, policy version and expiry. Material payload changes require a new approval.

## 7. Capability dependencies

The following dependency order is a design guide, not a final project plan:

1. **Trust foundation:** CAP-01, CAP-02, CAP-11, CAP-22.
2. **Useful interaction:** CAP-03, CAP-04, CAP-05, CAP-06.
3. **Governed execution:** CAP-07, CAP-09, CAP-10, CAP-17, CAP-20.
4. **Repeatable operations:** CAP-08, CAP-14, CAP-15, CAP-16, CAP-18, CAP-19.
5. **Proactive growth:** CAP-12, CAP-13, CAP-21.

Cross-cutting rule: no AI tool that creates an external side effect may ship before its identity, tenant scope, policy check, approval behaviour, audit event, idempotency and revocation path are defined and tested.

## 8. Proposed first coherent release boundary

A first public release should prove one complete, safe loop rather than expose a shallow version of every domain.

**Proposed first-release foundation**
- Secure account and personal workspace.
- Conversational goal capture and clarification.
- Structured goals, projects and tasks.
- Knowledge/file references with scoped access.
- A small set of AI capabilities that can research, plan, draft and execute low-risk bounded tasks.
- Durable task status, cancellation and progress.
- Action-level permissions, approvals, budgets and audit.
- In-app notifications and reliable completion reporting.
- Web plus Tauri 2 desktop; Android readiness gated by native capability tests.
- Basic platform operations, usage controls, export and deletion.

**Candidate first outcome:** a user describes a real goal, SIDON creates a plan and workspace context, the user approves a bounded task, SIDON executes it, verifies the result, records the evidence and notifies the user.

This release boundary is a proposal. User interviews, repository audit, architecture decisions and cost modelling may change it.

## 9. Explicitly defer or constrain

These areas should be represented in the long-term model but not assumed to be first-release requirements:

- Full department/org-chart simulation and autonomous multi-department management.
- Unrestricted autonomous customer outreach.
- Broad advertising campaign execution.
- Payroll, HR hiring/discipline and employment decisions.
- General-purpose banking, custody or money transfer.
- Complex accounting and jurisdiction-specific tax filing.
- Industry-specific compliance workflows before a target market is validated.
- Large-scale multi-agent collaboration before single-agent execution is safe and observable.
- Dedicated graph database, vector database or microservice fleet before benchmarks justify them.
- Always-on local execution on Android.

## 10. Open product questions

1. Which user segment should be the first commercial beachhead, while preserving the universal platform model?
2. What is the smallest first outcome users will pay for or repeatedly use?
3. Is the first release primarily personal productivity, professional services operations, or a flexible goal-to-outcome assistant?
4. Which capabilities must be available without a paid model/API, given the existing free-model preference?
5. Which integrations are required for the first market and what data processing may be cloud-hosted?
6. What is the minimum supported offline experience on desktop and Android?
7. Which customer communications can be enabled at launch, in which jurisdictions and under what consent model?
8. What financial functionality is recordkeeping only versus actual payment initiation?
9. What pricing and usage limits make background AI execution sustainable?
10. Which parts of the existing founder/venture domain should be generalised, retained as a template, or retired?

## 11. Evidence and validation backlog

| ID | Validation task | Why it matters | Exit evidence |
|---|---|---|---|
| VAL-01 | Complete repository inventory: packages, routes, screens, stores, migrations, commands and tests | Avoid missing existing work or duplicating domains | Source map with file paths and verification level |
| VAL-02 | Trace identity and workspace creation end-to-end | Public multi-tenant foundation | Route → service → store → schema → test trace |
| VAL-03 | Trace task and agent assignment/run lifecycle | Establish real execution status | Persisted state and runtime trace with failure/recovery tests |
| VAL-04 | Trace policy/approval/budget to every side-effect boundary | Verify governance is enforced, not just stored | Deny/approve/revoke tests at execution boundary |
| VAL-05 | Inventory files, search, retrieval and access controls | Determine canonical knowledge foundation | File lifecycle, ACL and tenant-isolation evidence |
| VAL-06 | Inventory UI routes and current interaction flows | Preserve useful experience and quantify redesign | Screen catalogue and screenshots/wireframes |
| VAL-07 | Verify Tauri 2 desktop and Android capabilities | Validate cross-platform promises | Platform capability matrix and physical-device test |
| VAL-08 | Compare cloud workflow options against required lifecycle | Select durable execution model | Reproducible prototype and decision record |
| VAL-09 | Interview representative users from at least three segments | Validate jobs, urgency and willingness to adopt | Interview notes and synthesised evidence |
| VAL-10 | Threat-model public multi-tenant execution | Protect data and autonomous side effects | Threat model, controls and test plan |
| VAL-11 | Cost-model model inference, storage, messaging and workflow usage | Establish viable public pricing | Unit economics and plan-limit proposal |
| VAL-12 | Validate first-release outcome with users | Prevent broad but shallow launch | Usability evidence and measurable acceptance criteria |

## 12. Definition of done for this capability map

This map is ready to become the approved product baseline only when:

- Every capability has an agreed outcome, boundary, priority and measurable acceptance criteria.
- Current implementation status has been checked against the actual current `main` source and tests.
- Persona and workflow assumptions have been validated with user research.
- P0 dependencies and release boundaries are agreed.
- Data ownership and permission scope are consistent across domains.
- Security, privacy, financial and communication constraints are reviewed.
- Open questions are assigned owners or explicitly accepted as unresolved.
- The founder approves the baseline and the resulting architecture work.

**This document does not authorise production feature implementation.** It is the shared map used to plan the next diagrams, journeys, specifications and validation work.
