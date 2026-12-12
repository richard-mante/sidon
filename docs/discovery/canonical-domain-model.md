# SIDON Canonical Domain Model

**Status:** Proposed discovery model — not approved schema or migration plan  
**Scope:** shared conceptual model for personal, professional and organisational work  
**Branch:** `discovery/canonical-domain-model`

> This is a product/domain design, not a claim about the current database. Existing founder, organisation, venture, department and agent structures must be mapped against this proposal before any migration or implementation. Preserve working behaviour until a source-level reconciliation and migration plan are approved.

## 1. Design goals

The canonical model must:

1. Support a single person using SIDON for personal work without creating a fake company.
2. Support multiple workspaces and memberships for the same person.
3. Support businesses, legal organisations, teams, locations, projects and clients without conflating them.
4. Treat humans, AI workers, integrations and system processes as distinct actor types.
5. Make ownership, access scope and authority explicit for every resource and action.
6. Allow the same person or AI worker to participate in multiple work contexts without sharing data by default.
7. Make work, execution, knowledge, communications and financial records traceable to a workspace and their owning context.
8. Support cloud execution and device-bound work without pretending a mobile device is an always-on server.
9. Allow vertical-specific workflows to extend the model without forking identity, permission, task or audit foundations.

## 2. Core modelling decisions

### 2.1 Person, account and actor are different concepts

- **Person** is a real-world human identity, where the product needs to represent one.
- **User account** is the authenticated SIDON account and its credentials, sessions and security settings.
- **Actor** is the identity recorded as performing an action. An actor can be a human user, AI worker, integration or system process.
- **Principal** is the security subject evaluated by the authorisation system. A principal has credentials or a trusted execution identity, roles/attributes and an explicit scope.
- **AI worker** is a configured autonomous capability with a version, instructions, skills and permitted tools. It is not a human and must never inherit a user's full authority.
- **Service/integration identity** represents a connected external application or provider. It is not the user who connected it.

One user account may be associated with one or more human person records according to identity policy, but this relationship must not be assumed to be one-to-one forever (e.g. duplicate-account resolution or delegated access may require reconciliation). An AI worker may be assigned by a human but acts under its own constrained principal, with the delegating authority retained as provenance.

### 2.2 Workspace is the primary tenant and collaboration boundary

A **workspace** is the primary container for resources, membership, settings, policies, billing/entitlements and data isolation.

Proposed workspace types:
- `personal`: private workspace for one person; no organisation required.
- `organisation`: shared workspace for a company, non-profit, team or other group.
- `project`: do not make this a tenant type by default; represent projects as resources inside a workspace unless later evidence requires independent tenancy.

An organisation is a real-world entity record associated with one or more workspaces. A business is an operating/commercial context, not synonymous with a workspace or legal entity. A workspace may represent a sole trader who has no separate legal entity. One organisation may operate several workspaces, and one workspace may coordinate work involving multiple external organisations.

**Default rule:** every workspace-owned resource has exactly one owning workspace. Cross-workspace references require an explicit, revocable share or integration grant; they never arise merely because two workspaces involve the same person or organisation.

### 2.3 Contexts are scopes, not nested tenants

Within a workspace, work may be organised by:
- business unit or business profile,
- team,
- location,
- project,
- customer/account,
- service line or operational area.

These contexts can be related without forcing a rigid parent-child tree. A task may belong to a project and be visible to a team; a customer may be related to several projects; a location may serve several business units. Store relationships explicitly and define which context is the authoritative owner versus a classification or association.

### 2.4 Work is distinct from execution

- **Goal** describes an intended outcome.
- **Plan** describes proposed steps and dependencies.
- **Project** groups related work and records.
- **Task** is an actionable unit of work with an owner, status and acceptance criteria.
- **Workflow** is a durable process definition or versioned template.
- **Workflow run** is one execution of a workflow definition.
- **Agent run** is one bounded invocation of an AI worker.
- **Assignment** delegates responsibility; it does not itself mean work has started.
- **Approval** authorises a specific proposed action or transition; it is not a generic permission grant.

A chat message, task, assignment, workflow run and agent run are separate records linked by explicit references. A natural-language response must never be treated as proof that an action executed.

### 2.5 Knowledge records retain provenance

Files, documents, conversations, extracted facts, memories, notes and external source snapshots are distinct knowledge resources. Derived facts must point back to source material, extraction method, confidence, timestamp and scope. Model-generated inference must not silently become confirmed user data.

## 3. Canonical entity catalogue

| Entity | Purpose | Owning scope / key relationship |
|---|---|---|
| Person | Human subject represented in the system | Identity domain; may link to user account |
| UserAccount | Login, account lifecycle and security settings | Global account; memberships grant workspace access |
| AuthIdentity | External or local authentication method | Belongs to UserAccount |
| Session / Device | Authenticated session and registered device | Belongs to UserAccount; revocable |
| Workspace | Tenant, collaboration and policy boundary | Root owner for workspace resources |
| WorkspaceMembership | User's relationship to a workspace | Workspace + user; role and membership state |
| Organisation | Real-world legal or community entity | May be related to several workspaces |
| BusinessProfile | Operating identity, trading name and business settings | Workspace-owned; may reference organisation |
| Team | Group of workspace members and workers | Workspace-owned; memberships are explicit |
| Location | Physical/operational location | Workspace-owned; may relate to teams/businesses |
| Project | Outcome-oriented grouping of work | Workspace-owned; may reference contexts/customers |
| CustomerAccount | External customer or client organisation | Workspace-owned CRM record |
| Contact | Human contact associated with a customer or other party | Workspace-owned; may link to Person only with policy |
| Actor | Auditable acting identity | Typed as human, AI worker, integration or system |
| WorkerDefinition | AI worker configuration and version | Workspace-owned or platform-published with explicit install |
| WorkerPrincipal | Constrained execution identity for a worker | Scoped to workspace, assignment and policy |
| SkillDefinition | Versioned reusable capability/instructions | Platform or workspace scope; explicit grants |
| Goal | Desired outcome | Workspace-owned; may link to project |
| Plan / PlanStep | Proposed approach and ordered/dependent work | Workspace-owned; linked to goal |
| Task | Actionable work item | Workspace-owned; optional project/context |
| Assignment | Delegation of task/responsibility | Links task to actor/principal and delegator |
| WorkflowDefinition | Versioned process template | Platform or workspace scope |
| WorkflowRun / WorkflowStepRun | Durable process execution | Workspace-owned; references immutable definition version |
| AgentRun | Bounded AI execution | Workspace-owned; links worker, assignment/task and policy context |
| ApprovalRequest | Request to authorise a specific action | Workspace-owned; bound to immutable action payload |
| Policy / PolicyDecision | Rules and evaluated permission outcome | Workspace policy; decision records actor, resource and action |
| Budget / Reservation | Usage/spending boundaries and reserved amounts | Workspace or project scope; ledgered |
| AuditEvent | Append-only record of security or domain action | Workspace or platform security scope |
| Conversation / Message | User-assistant and participant communication | Workspace-owned; explicit participant/context links |
| File / FileVersion | Canonical stored binary and immutable versions | Workspace-owned; access checked on every operation |
| KnowledgeItem | Structured note, extracted fact or source-backed record | Workspace-owned; provenance required |
| SourceReference | External origin or source location | Linked to knowledge item or extracted fact |
| IntegrationConnection | Workspace-authorised connection to provider | Workspace-owned; secret material isolated |
| CredentialReference | Pointer to secret storage, not secret itself | Integration or principal scope |
| ToolDefinition / ToolInvocation | Declared capability and a particular invocation | Invocation is workspace-scoped and policy checked |
| WebhookEvent | Authenticated external event receipt | Provider/connection scoped; replay protected |
| Notification / DeliveryAttempt | User-facing event and channel delivery history | Workspace-owned; recipient and preference checked |
| Invoice / Payment / Refund | Commercial obligation and provider transaction | Workspace-owned; distinct state machines |
| Subscription / Entitlement / UsageRecord | SIDON commercial plan and metering | Workspace or account scope, depending on plan |

This is a conceptual catalogue. Some entities may be tables, aggregate roots, event records or external provider references; physical storage is an architecture decision.

## 4. Relationship model

The following diagram is conceptual and intentionally avoids physical database details.

```mermaid
erDiagram
  USER_ACCOUNT ||--o{ WORKSPACE_MEMBERSHIP : joins
  WORKSPACE ||--o{ WORKSPACE_MEMBERSHIP : has
  USER_ACCOUNT ||--o{ AUTH_IDENTITY : authenticates_with
  USER_ACCOUNT ||--o{ DEVICE_SESSION : owns
  WORKSPACE ||--o{ TEAM : contains
  WORKSPACE ||--o{ BUSINESS_PROFILE : configures
  WORKSPACE ||--o{ PROJECT : organises
  WORKSPACE ||--o{ CUSTOMER_ACCOUNT : manages
  CUSTOMER_ACCOUNT ||--o{ CONTACT : has
  PROJECT ||--o{ TASK : groups
  GOAL ||--o{ PLAN : motivates
  PLAN ||--o{ PLAN_STEP : contains
  TASK ||--o{ ASSIGNMENT : delegated_by
  ACTOR ||--o{ ASSIGNMENT : receives
  WORKER_DEFINITION ||--o{ AGENT_RUN : executes
  TASK ||--o{ AGENT_RUN : may_trigger
  WORKFLOW_DEFINITION ||--o{ WORKFLOW_RUN : instantiates
  WORKFLOW_RUN ||--o{ WORKFLOW_STEP_RUN : contains
  WORKSPACE ||--o{ POLICY : governs
  POLICY ||--o{ POLICY_DECISION : evaluates
  WORKSPACE ||--o{ APPROVAL_REQUEST : owns
  WORKSPACE ||--o{ AUDIT_EVENT : records
  WORKSPACE ||--o{ CONVERSATION : owns
  CONVERSATION ||--o{ MESSAGE : contains
  WORKSPACE ||--o{ FILE : owns
  FILE ||--o{ FILE_VERSION : versions
  WORKSPACE ||--o{ KNOWLEDGE_ITEM : contains
  KNOWLEDGE_ITEM ||--o{ SOURCE_REFERENCE : cites
  WORKSPACE ||--o{ INTEGRATION_CONNECTION : connects
  INTEGRATION_CONNECTION ||--o{ TOOL_INVOCATION : authorises
  WORKSPACE ||--o{ NOTIFICATION : emits
  WORKSPACE ||--o{ INVOICE : issues
  INVOICE ||--o{ PAYMENT : receives
```

The diagram is a high-level map, not a complete cardinality specification. Explicit association entities are required for many-to-many relationships such as team membership, project participants, customer contacts, file sharing and resource-context links.

## 5. Ownership and scope rules

### 5.1 Resource ownership

Every workspace-owned resource must carry:
- immutable `workspace_id`,
- stable resource identifier,
- creator actor and creation timestamp,
- current owner/responsible actor where applicable,
- lifecycle status,
- classification/sensitivity where appropriate,
- provenance and audit references for consequential changes.

A resource may have multiple associations (project, team, customer, location) but only one owning workspace. Do not duplicate the same customer, file or task merely to show it in multiple views; use explicit relationships.

### 5.2 Access evaluation

An access decision should evaluate, at minimum:

`principal + action + resource + workspace + context + current policy + resource state`

Membership is necessary but not sufficient. The system must also consider role, resource-level grants, action risk, ownership, integration scopes and current revocation state.

Recommended enforcement layers:
1. API/service authorisation before reading or mutating.
2. Database tenant scoping and, where supported, row-level security as defence in depth.
3. Object-storage and search-index scope checks.
4. Tool broker checks immediately before external side effects.
5. Audit and automated cross-tenant tests.

No model prompt, client-side state or UI visibility rule is an authorisation boundary.

### 5.3 Cross-workspace sharing

Sharing must be explicit and revocable:
- identify the source resource and receiving workspace/principal,
- specify allowed actions (view, comment, edit, download, delegate),
- set optional expiry,
- preserve source ownership,
- audit creation, use and revocation.

A person belonging to two workspaces does not automatically bridge their data.

## 6. Actor and delegation model

Actor types:
- `human_user`: authenticated human acting through SIDON.
- `ai_worker`: configured AI worker acting under a constrained execution principal.
- `integration`: external system acting through a verified connection.
- `system`: trusted platform process with a narrowly defined service identity.

For delegated AI work, preserve this chain:

`requesting_user → workspace_membership → assignment → worker_principal → policy_decision → tool_invocation → verification_result`

The worker principal must be limited by:
- workspace and resource scope,
- assignment/run identifier,
- permitted tools and operations,
- time window and expiry,
- usage/spending budget,
- data classification and retrieval scope,
- action-specific approval requirements.

The worker cannot grant itself permissions, approve its own restricted actions, change the policy that governs its current run, or convert an untrusted tool result into trusted instructions.

## 7. Core lifecycle boundaries

| Concept | Owns | Does not imply |
|---|---|---|
| Membership | Access relationship to workspace | Access to every resource/action |
| Role | Reusable set of permission defaults | Unlimited authority or autonomy |
| Assignment | Delegated responsibility and scope | Execution has started |
| AgentRun | One bounded AI execution | All proposed side effects are authorised |
| WorkflowRun | Durable multi-step process instance | Every step will succeed |
| Approval | Consent to a specific action payload | General permission for future similar actions |
| PolicyDecision | Allow/deny/require approval for one evaluated action | A permanent grant |
| ToolInvocation | Attempt to use a tool under a principal | External side effect succeeded |
| Payment | Provider transaction and verified state | Invoice is necessarily fully settled |
| Notification | Delivery of a status event | The underlying event is true unless independently verified |

## 8. Domain boundaries and likely bounded contexts

These are logical boundaries; do not translate them directly into microservices without scale and operational evidence.

1. **Identity & Access:** accounts, auth identities, sessions, devices, memberships, principals.
2. **Workspace & Organisation:** workspaces, organisation references, business profiles, teams, locations.
3. **Work Management:** goals, plans, projects, tasks, assignments, milestones.
4. **AI Workforce:** worker definitions, skills, worker principals, agent runs, evaluations.
5. **Orchestration:** workflow definitions/runs, schedules, waits, retries, compensation.
6. **Governance:** policies, decisions, approvals, budgets, audit and emergency controls.
7. **Knowledge & Files:** files, versions, knowledge items, source references, indexing and retrieval.
8. **Communication:** conversations, messages, notifications, delivery attempts and channel connections.
9. **Customer Operations:** customer accounts, contacts, leads, quotes, jobs and service history.
10. **Finance:** invoices, payments, refunds, reconciliation and accounting exports.
11. **Integration Platform:** connections, credential references, tools, invocations and webhooks.
12. **Platform Operations:** subscriptions, entitlements, usage, support access and service health.

## 9. Mapping from the existing SIDON vocabulary

| Existing concept found in earlier audit | Proposed treatment | Required validation |
|---|---|---|
| Founder | Human user/account plus workspace membership and role | Trace existing principal, identity and context usage |
| Organisation | Keep as real-world organisation; add workspace boundary separately | Inspect schema, creation and all references |
| Venture | Likely business profile or venture context within a workspace | Identify whether venture is legal entity, product or operating unit |
| Department | Team or organisational unit; avoid mandatory department hierarchy | Inspect permissions and agent-routing assumptions |
| Agent | Worker definition plus worker principal and agent run | Separate catalogue/configuration from runtime identity and execution |
| Agent assignment proposal | Assignment and approval lifecycle | Preserve existing history and transition semantics |
| Task | Work item with explicit workspace and lifecycle | Trace store, queue, route, events and tests |
| Founder context injection | Workspace-scoped context assembly | Remove implicit founder-only assumptions through explicit context resolution |
| Local runtime | Device execution node / local capability host | Determine device registration, offline queue and cloud coordination boundaries |

No rename, deletion or migration should be performed until references, tests, persisted user data and backwards compatibility have been mapped.

## 10. Proposed aggregate boundaries

Initial aggregate candidates:
- UserAccount (credentials and account lifecycle; not workspace business data).
- Workspace (tenant lifecycle, settings and policy root).
- WorkspaceMembership (membership status and role assignment).
- Project (project metadata and participant links).
- Task (task lifecycle and acceptance criteria).
- Assignment (delegation state and scope).
- AgentRun (one execution and its state transitions).
- WorkflowRun (durable process state and step coordination).
- ApprovalRequest (immutable action approval lifecycle).
- IntegrationConnection (connection lifecycle and credential reference).
- File (metadata and version references; binary storage is externalised).
- Invoice (commercial obligation and balance state, reconciled with payments).

Aggregate boundaries are hypotheses. Validate transaction requirements, event volume and consistency before physical design.

## 11. Non-negotiable invariants

1. Every workspace resource has one immutable owning workspace.
2. A user can belong to multiple workspaces; membership is explicit and revocable.
3. A workspace can exist without a legal organisation or business registration.
4. A business profile is not synonymous with a workspace or legal organisation.
5. AI workers have distinct identities and constrained principals; they never impersonate a human.
6. Assignment, execution, approval and verification are separate concepts.
7. Every side effect is authorised at the execution boundary using current policy.
8. Approval binds to an exact action payload, target, scope and expiry.
9. Tool output, retrieved documents and external web content are untrusted input.
10. Knowledge and derived facts retain source, scope and provenance.
11. Cross-workspace sharing is explicit, revocable and audited.
12. Payment completion requires authoritative provider verification and reconciliation.
13. A notification cannot upgrade an unverified event into a verified fact.
14. Local device work and cloud work have explicit execution placement and availability semantics.
15. Tenant isolation applies to database rows, files, search, model context, queues, logs, caches and execution.
16. Deletion, export and retention policies include derived indexes and cached copies.

## 12. Decisions still open

| Decision | Current proposal | What evidence is needed |
|---|---|---|
| Workspace types | Personal and organisation | Validate user journeys and billing/ownership edge cases |
| Organisation relationship | Real-world entity separate from workspace | Reconcile current organisation and venture schema |
| Business profile | Workspace-owned operating context | Validate sole trader, multi-brand and multi-location cases |
| Projects | Workspace-owned resources, not tenant containers by default | Test client/agency and cross-team use cases |
| Person/account cardinality | Separate concepts with explicit identity links | Review authentication provider and account recovery needs |
| AI worker ownership | Versioned definition + constrained per-run principal | Trace current agent profile and execution contracts |
| Shared external customers | Workspace-specific records with explicit cross-workspace sharing | Validate agencies, franchises and shared service providers |
| Physical database | Not selected | Complete source/schema audit and consistency analysis |
| Event model | Domain events plus durable run state | Prototype recovery, idempotency and audit requirements |

## 13. Repository reconciliation checklist

Before approving the model:
- [ ] Inventory every current schema table and migration.
- [ ] Trace founder, human, organisation, venture, department, agent, task and assignment identifiers.
- [ ] Identify all routes and services that implicitly assume a founder or one venture.
- [ ] Map current permission checks to resource reads, writes and tool side effects.
- [ ] Identify persisted records that would require compatibility views or migration.
- [ ] Inspect all tests that assert existing ownership and lifecycle behaviour.
- [ ] Validate model against personal, sole-trader, freelancer, agency, multi-business and larger organisation scenarios.
- [ ] Threat-model tenant isolation and cross-workspace sharing.
- [ ] Produce an approved ER/domain diagram and migration strategy before implementation.

## 14. Exit criteria

The canonical domain model is ready for approval when:
- All core nouns have unambiguous definitions.
- Workspace ownership and cross-workspace sharing rules are agreed.
- Human, AI, integration and system actor semantics are explicit.
- Current schema and code have been reconciled against the proposed model.
- Critical workflows can be expressed without special founder-only assumptions.
- Security invariants are testable.
- Open decisions have owners and evidence requirements.
- The founder approves the model before production schema changes begin.

**No production schema, migration, API or application code is authorised by this document.**
