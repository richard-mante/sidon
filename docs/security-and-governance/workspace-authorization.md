# Workspace Authorization Architecture

**Status:** Target architecture with partially implemented identity, session, membership and role foundations; workspace tenancy migration remains outstanding  
**Scope:** identity, workspace membership, resource authorization, delegated AI/service principals, sharing and tenant isolation  
**Evidence baseline:** bounded source inspection of `organization-store.ts`, `principal.ts`, `identity-store.ts`, canonical domain model and runtime router on the discovery branch  
**Related:** [Canonical domain model](../discovery/canonical-domain-model.md), [Domain reconciliation](../discovery/domain-reconciliation.md), [Governed execution broker](execution-broker-architecture.md), [Threat model](threat-model.md), [SEC-03 diagram](../diagrams/drawio/SEC-03-workspace-authorization-model.drawio)

> This document proposes the security model needed for a public multi-tenant SIDON. It does not describe current production behaviour. Do not implement this as a parallel permission system or migrate data until the open decisions and compatibility plan are reviewed.

## 1. Executive recommendation

Make **Workspace** the primary tenant, membership and policy boundary. A workspace can be personal or organisation-backed. Keep real-world organisations, business profiles, teams, locations, customers and projects as distinct resources inside or related to workspaces; none should silently substitute for tenant ownership.

Every protected request must resolve an explicit workspace context, authenticate a principal, establish the actor/delegation chain, authorize both the requested action and target resource, and then pass any action-specific policy, approval and budget checks. A workspace identifier supplied by a client is a selector, never proof of access.

The authorization model must support:
- a person using SIDON privately without creating a company;
- one account participating in several personal and organisation workspaces;
- owners, administrators, members, guests and narrowly scoped collaborators;
- AI workers and integrations acting as constrained service principals;
- explicit cross-workspace sharing with revocation and audit;
- platform support access that is separate from tenant membership;
- consistent tenant isolation across APIs, databases, files, search, graphs, queues, caches, logs, analytics and model context.

The existing organisation/venture model is a useful compatibility source, not a safe long-term tenant abstraction. Preserve its records and event history during transition.

## 2. Current implementation: verified source observations

The following statements are limited to the files inspected; they are not a complete security audit.

| Area | Source-inspected behaviour | Consequence |
|---|---|---|
| Organisation and venture storage | `organizations`, `ventures` and append-only `scope_membership_events` are persisted in SQLite. | There is a reusable historical membership ledger, but its subject and scope differ from workspace membership. |
| Bootstrap | Store initialization seeds a `founder` organization and `sandbox` venture, and grants `founder:local` organization membership. | The default data model assumes a founder-owned organisation and venture. |
| Principal | `RuntimePrincipal` has actor type `founder | human`, authenticated identity and session ID; it contains no workspace or default scope. | Authentication is workspace-neutral. Workspace/scope selection and authorization remain separate request concerns. |
| Default scope | `auth.me` and `scopes.list` may still expose an optional legacy default scope for UI continuity. | This value is informational convenience only; protected task and operation routes inspected require explicit scope and reauthorize it. |
| Access checks | `assertOrganizationAccess` and `assertScopeAccess` inspect active organization/venture state and latest membership events. | Preserve the explicit active-state and revocation checks; generalize them to workspace/resource authorization. |
| Administration | Legacy organisation/venture creation and `scope.membership.set` remain local-founder operations. Workspace membership, role grants, invitations and ownership transfers now have dedicated stores and runtime permission checks. | Basic workspace administration is implemented, but public workspace provisioning, personal workspaces, delegated support access and a full workspace tenant boundary remain outstanding. |
| Workspace creation route | `createWorkspaceWithVenture` creates an organization plus an initial venture in one transaction. | The existing “workspace” concept is coupled to a company-like organization and cannot represent a personal workspace as-is. |
| Human identity | `human_identities` stores human login identities; credentials and sessions have separate records and append-only event histories. | Retain the identity/session foundations; workspace membership must not be conflated with authentication identity. |

These observations do not establish database row-level security, cloud multi-instance safety, full route coverage, or runtime-verified tenant isolation.

## 3. Core security concepts

### 3.1 Account, person, actor and principal

- **User account:** authentication subject, credentials, sessions, recovery and account security.
- **Person:** optional real-world person record; not required to authorize a login.
- **Actor:** the auditable entity that performed an event: human, AI worker, integration or system process.
- **Principal:** the security subject presented to authorization. It includes a stable principal ID, type, credential/trust source, status and applicable attributes.
- **Delegation:** a bounded grant from one principal to another. It records who delegated, what authority was delegated, for which workspace/resources/actions, under what limits and until when.
- **Execution identity:** a short-lived or durable service identity used by a worker or integration. It must not reuse a human session token.

An actor is never re-labelled as another actor to make a permission check pass. If an AI worker acts on a user's instruction, record both the worker principal and the human delegator, plus the originating assignment/request. The worker's effective authority is the intersection of its own grants, the delegation grant, the workspace policy and the action-specific constraints.

### 3.2 Workspace and ownership

Proposed workspace types:
- `personal`: private work area owned by an individual account; no legal organisation or business required.
- `organisation`: shared work area governed by an organisation's membership and policies.

A workspace has one stable ID, lifecycle status, type, owner/control model, settings and policy version. Organisation records remain separate and may be associated with one or more workspaces. A business profile is an operating identity and may reference an organisation, but neither changes the workspace's tenant boundary.

Every workspace-owned resource has exactly one authoritative `workspace_id`. Other workspaces may see a resource only through an explicit share/reference or an authorized integration. Avoid dual ownership: a shared file or customer record remains owned by its source workspace, while the recipient receives a scoped grant or a deliberately created copy with provenance.

Projects, teams, locations, customers and departments are contexts within a workspace, not nested tenant boundaries by default. They can be used to narrow access, but they cannot widen it beyond workspace membership.

### 3.3 Membership and role assignment

A `WorkspaceMembership` represents a user's relationship with a workspace. Proposed fields:

| Field | Purpose |
|---|---|
| `id` | Stable membership identifier |
| `workspace_id` | Tenant boundary |
| `user_account_id` | Human account; never an AI worker |
| `status` | invited, active, suspended, revoked |
| `role_binding_ids` | One or more role assignments, possibly scoped to resources |
| `joined_at`, `expires_at` | Lifecycle and optional expiry |
| `invited_by`, `accepted_at`, `revoked_by`, `reason` | Provenance and accountability |
| `version` | Concurrency / optimistic update control |

Membership lifecycle events are append-only. Current status is a projection of events or a carefully maintained current-state row plus immutable history. Invitation acceptance must prove control of the intended account. Revocation must take effect on the next authorization decision and invalidate cached capabilities/sessions as required.

Do not encode all permissions into a single role string. A role is a named bundle of permissions; a permission is an action on a resource; a role binding attaches a role to a principal and scope. Role definitions and assignments should be independently versioned.

Illustrative built-in roles (names are proposals, not final product taxonomy):
- **Owner:** workspace governance, ownership transfer and destructive lifecycle actions.
- **Administrator:** member, settings and operational administration, excluding owner-only ownership transfer.
- **Manager:** delegated operational scope such as a team, project or location.
- **Member:** ordinary work on assigned or generally visible resources.
- **Guest:** explicitly shared, narrow read or contribution access.

A workspace may define custom roles from a permission catalogue. System invariants still apply: custom roles cannot grant platform operator privileges, bypass approval requirements, disable audit, or override hard tenant boundaries.

### 3.4 Resource authorization

Authorization is not just “is this user a member?”. Every protected operation evaluates:

1. Is the principal authenticated and active?
2. Is the selected workspace active?
3. Is the principal an active member or a valid service principal/delegate in that workspace?
4. Is the requested resource owned by that workspace, or reachable through an active share grant?
5. Does the principal have the required permission on that resource and its relevant context?
6. Is the action permitted by policy, risk, approval, budget and emergency-stop rules?
7. Is the authorization still valid at the moment a side effect is dispatched?

Use a deny-by-default permission catalogue with typed action names, resource types and resource IDs. Example permissions include `workspace.member.invite`, `project.read`, `customer.update`, `file.share`, `invoice.issue`, `payment.refund` and `integration.invoke`. These are examples, not a complete permission catalogue.

Resource visibility should be explicit: private to owner, selected members, team, project participants, workspace members or explicitly shared. Avoid implicit access merely because a person is assigned to a task or appears in a customer contact record.

For hierarchical scopes, define whether a grant applies to a resource itself, descendants, or an explicit set. Never assume that a team/project/location relationship automatically propagates permissions. Permission inheritance must be documented, bounded, testable and explainable to users.

### 3.5 Service principals: AI workers and integrations

AI workers, integrations, scheduled jobs and internal services must have distinct principal types and credential lifecycles. They are not human memberships.

A worker principal should be bound to:
- a specific workspace installation or workspace-owned worker;
- a worker definition and immutable version;
- the assignment/run that activated it;
- an explicit delegator and delegation grant;
- a capability allowlist and resource scope;
- an expiry, revocation state and execution budget.

An integration principal should be bound to a workspace connection, provider, granted OAuth/API scopes, secret reference and webhook identity. It must not inherit all permissions of the user who connected it. Reauthorizing an integration is a new grant/version, not silent expansion.

Service principals cannot create new authority for themselves, approve their own consequential actions, grant membership, change billing ownership or bypass the execution broker. Human approval remains a distinct actor event.

### 3.6 Cross-workspace sharing

Cross-workspace access is explicit, narrow and revocable. A `ShareGrant` should identify:
- source workspace and resource;
- recipient workspace or named principal;
- allowed actions (read, comment, edit, download, execute only where appropriate);
- optional resource sub-scope and data classification;
- grantor, reason, creation time and expiry;
- status/version and revocation actor/time.

A recipient must not be able to re-share unless the grant explicitly allows onward sharing. Revoking a share blocks future reads and actions; cached copies, derived indexes and downloaded files need defined invalidation/retention behaviour. For derived knowledge, retain provenance and re-evaluate whether the derived record remains accessible after source access is revoked.

If a workflow requires a copy in another workspace, create a new owned resource with source reference, import actor, timestamp and classification. Do not disguise copying as shared ownership.

## 4. Request and authorization contract

Every API request that accesses workspace data should carry an explicit workspace selector (for example a path segment or a validated request context). The server resolves it to an internal `AuthorizedWorkspaceContext`; clients cannot construct that trusted context.

Proposed context fields:
- `request_id`, `workspace_id`, `principal_id`, `actor_id`;
- `delegator_id` and `delegation_id`, when acting on behalf of another principal;
- `membership_id` or service grant reference;
- `resource_scope` and policy version;
- session/device assurance and authentication time;
- trace/correlation identifiers.

The API layer must reject missing or ambiguous workspace context for workspace-owned resources. Do not silently fall back to a default workspace. Workspace discovery/switching is a separate, narrowly scoped operation that lists only workspaces the principal may access.

A client-supplied workspace ID, resource ID, role name, actor ID or “owner” claim is untrusted input. Resolve all authority server-side from authenticated identity, membership/delegation records and current resource ownership. For a resource ID, first load its authoritative workspace owner, then authorize; do not trust a client-provided `workspace_id` that conflicts with the stored owner.

The broker must re-check membership, resource grant, delegation, policy, approval, budget and emergency-stop state immediately before dispatch. A previously issued approval or queued invocation is not a permanent capability.

## 5. Tenant isolation requirements

The workspace boundary must be enforced at every layer, not only in UI navigation or API handlers.

| Layer | Required invariant |
|---|---|
| API and RPC | Every workspace operation has an authorized workspace context; object IDs are checked against their actual owner. |
| Relational database | Workspace-owned rows include `workspace_id`; composite foreign keys or equivalent constraints prevent cross-workspace references. Query helpers require workspace context. Evaluate PostgreSQL row-level security if cloud PostgreSQL is selected; application checks remain mandatory. |
| Local SQLite | Keep equivalent ownership constraints and authorization checks; SQLite is not treated as proof of multi-tenant cloud isolation. |
| Object storage / Drive | Object keys are not security boundaries. Every read, preview, transform, download, share and delete resolves metadata and checks workspace/resource authorization. |
| Search / vector / graph | Tenant filter is mandatory before retrieval, not a post-filter. Index documents, embeddings, graph nodes/edges and caches carry workspace ownership and source provenance. |
| Queues / workflows | Jobs carry immutable workspace/principal/delegation references. Workers re-authorize before every side effect; queue names or message payloads do not grant access. |
| Cache | Cache keys include workspace and relevant policy/version context. Revocation invalidates or safely expires cached authorization and data. |
| Logs / traces / analytics | Workspace-scoped data is access-controlled and minimized. Platform telemetry must not become an unrestricted cross-tenant content store. |
| Model context | Only authorized workspace data enters prompts, retrieval results, memory or tool context. Do not mix tenants in shared conversation state. |
| Backups / exports | Restore, export and support tooling preserve workspace boundaries and authorization metadata. |
| Notifications | Recipients and content are resolved within the authorized workspace; avoid leaking resource names or snippets across tenants. |

A workspace ID column alone is insufficient. Require negative isolation tests at the repository/query, API, retrieval, queue and storage layers.

## 6. Platform support and operator access

Platform operators are not workspace owners and must not be inserted into customer workspaces as ordinary members. Support access should be a separate privileged-access workflow:
- purpose and ticket/reference required;
- just-in-time grant, narrow resource/action scope and short expiry;
- step-up authentication and, for sensitive cases, customer approval;
- read-only by default; mutation requires separate explicit authorization;
- visible audit trail and customer-visible access history where appropriate;
- automatic expiry and immediate revocation;
- break-glass access monitored and reviewed after use.

A platform service identity may perform narrowly defined maintenance operations but cannot use a generic “superuser” bypass to read arbitrary customer content. Emergency controls must be explicit, logged and independently reviewable.

## 7. Proposed domain/API records

These are logical contracts, not physical table names or approved APIs:

| Record | Key relationships | Invariants |
|---|---|---|
| Workspace | optional Organisation; owner/control model | Stable tenant root; personal or organisation type |
| WorkspaceMembership | Workspace + UserAccount | Unique active membership per account/workspace; lifecycle audited |
| RoleDefinition | Workspace or platform catalogue | Versioned permission bundle; cannot grant forbidden platform capabilities |
| RoleBinding | Principal + Role + scope | Explicit scope, grantor, status and expiry |
| PermissionDefinition | Resource type + action | Typed, deny-by-default catalogue |
| ServicePrincipal | Worker/integration/system identity | Separate credential and lifecycle; cannot impersonate a human |
| DelegationGrant | Delegator + delegate + workspace + capability | Narrow, time-bound, revocable and auditable |
| ShareGrant | Source resource + recipient | Explicit action set, expiry, no implicit onward sharing |
| ResourceAcl / visibility policy | Workspace-owned resource | Narrowing policy; cannot widen beyond workspace |
| AuthorizationDecision | Principal + action + resource + policy version | Correlated, explainable, retained according to audit policy |
| PrivilegedAccessGrant | Operator + purpose + target scope | JIT, short-lived, audited and revocable |

Prefer a centralized authorization service/API and shared policy library rather than duplicating access logic in each route. Data stores may enforce additional constraints. The authorization service should return a decision plus reason codes and policy version; avoid leaking sensitive existence information in denial messages.

## 8. Migration from organisation/venture scope

Migration is a high-risk data and authorization change. No production migration is proposed in this document. Use an additive, observable, reversible sequence.

### Phase 0 — inventory and invariant capture
1. Inventory every table, contract, route, background job, index and file/object path that stores or derives `organizationId` / `ventureId`.
2. Record primary keys, foreign keys, uniqueness constraints, status semantics, membership-event history and seed assumptions.
3. Add fixtures representing founder, multiple humans, multiple organisations/ventures, revoked membership, missing membership and cross-scope references.
4. Define a deterministic mapping manifest and counts before changing schema.

### Phase 1 — additive workspace introduction
1. Add a workspace identity table and workspace type/status fields without removing organization or venture records.
2. Create one organisation workspace for each existing organization using a deterministic mapping, preserving original IDs as source references where safe.
3. Do not automatically create personal workspaces for every human identity until account/person semantics and ownership are decided. A personal workspace can be created on first use through an explicit, idempotent account onboarding operation.
4. Associate the existing organization with its mapped organisation workspace. Do not rename or repurpose organization records as workspaces.
5. Backfill workspace owner/membership projections from the existing `scope_membership_events` history. Preserve every original event; derive current active state using the same latest-event semantics and detect conflicting or malformed histories for manual review.
6. Keep the founder/sandbox seed mapping explicit and test it as legacy compatibility data, not a product default for new users.

### Phase 2 — resource ownership backfill
1. Add nullable `workspace_id` columns to workspace-owned tables and indexes in a numbered, transactional migration.
2. Backfill each record from its authoritative organization ID through the mapping manifest. Keep `venture_id` as a business/project context reference until its future meaning is agreed.
3. For rows with missing, contradictory or orphaned organization/venture references, stop and quarantine the row for review; never guess the destination tenant.
4. Add composite foreign keys/constraints where supported and validate all parent-child references.
5. Backfill knowledge, FTS/vector/graph indexes, object metadata, queued jobs and cache keys with the same owner mapping. Do not rebuild derived data without source provenance.

### Phase 3 — dual-read and compatibility
1. Introduce a server-side workspace resolver while retaining legacy scope resolution behind a compatibility adapter.
2. During a controlled transition, compare legacy scope authorization with workspace membership authorization in shadow mode; record mismatches without granting access based on the more permissive result.
3. Make the stricter result authoritative for sensitive reads and all side effects.
4. Add workspace-aware contracts and APIs. Existing callers must provide an explicit migration path; do not silently default workspace context.
5. If dual writes are unavoidable, make them transactional and observable. Prefer one authoritative write plus a derived projection over two independently mutable sources.

### Phase 4 — cutover
1. Switch each domain/route only after data parity, authorization parity and negative isolation tests pass.
2. Make `workspace_id` non-null for migrated workspace-owned records.
3. Remove implicit `resolveDefaultScope` from protected request authorization. Keep any UI convenience selection separate from security context.
4. Re-check queued work and pending approvals against current workspace membership, delegation and policy before resuming.
5. Keep old organization/venture identifiers as explicit context references where still meaningful; do not delete historical records or event logs.

### Phase 5 — retire compatibility only after evidence
1. Measure legacy reads/writes and identify every remaining consumer.
2. Export a migration report with row counts, orphan counts, mismatch counts and authorization test evidence.
3. Retire old authorization paths only after all consumers are migrated and rollback windows close.
4. Preserve audit and provenance links so historical actions remain explainable.

### Rollback and recovery
- Migrations must be additive first and tested against copies of real-shaped data.
- Maintain backups and a tested restore procedure before cutover.
- Use feature flags per domain/route; rollback switches authorization routing, not historical event deletion.
- Do not roll back to a permissive legacy path if workspace authorization found a tenant leak. Fail closed and investigate.
- Reconcile in-flight work before rollback; do not replay external side effects merely because a database migration is reverted.

## 9. Required test programme

| Test group | Required cases |
|---|---|
| Membership lifecycle | Invite/accept, duplicate invite, suspend, revoke, expiry, rejoin, concurrent role change |
| Workspace selection | Missing workspace, inaccessible workspace, stale selected workspace, account with several workspaces, personal workspace with no organisation |
| Object-level authorization | Guess another tenant's resource ID; mismatched client workspace ID; nested relation points to foreign tenant |
| Role/permission | Deny by default, custom role cannot escalate, scoped role does not escape project/team, role version changes |
| Delegation | Worker authority is intersection of worker grant and delegator authority; expired/revoked delegation; no self-approval; nested delegation blocked unless explicitly supported |
| Integration | OAuth scope reduction/revocation, disconnected connection, forged webhook, webhook replay |
| Sharing | Expiry/revocation, onward sharing, recipient removal, derived search/graph invalidation, downloaded copy policy |
| Platform support | No ambient support access, purpose/ticket required, expiry, customer approval, complete audit |
| Data layer | Cross-tenant foreign key, query helper without context, RLS policy bypass, connection pool/session context leakage |
| Retrieval | Search, vector, graph, cached context and model prompt cannot return foreign workspace records |
| Async execution | Queue payload tampering, stale membership, revoke while queued, re-check before dispatch, tenant-safe retry |
| Migration | deterministic backfill, orphan quarantine, event-history preservation, parity, rollback and restore rehearsal |

Every test must include a positive case and a negative cross-workspace case. Security acceptance requires automated regression tests at each enforcement boundary, not only unit tests for a pure permission function.

## 10. Open decisions

1. Is personal workspace creation automatic at account signup or deferred until the user first starts personal work?
2. Can one user have multiple personal workspaces, or exactly one?
3. Is workspace ownership always one account, or can ownership be held by a governed owner group?
4. What exact role catalogue ships initially, and which roles can approve financial/security-sensitive actions?
5. Which resources support per-resource ACLs versus simpler visibility levels?
6. Can cross-workspace sharing include edit rights, or should v1 be read/comment plus explicit copy?
7. What support access can exist without customer approval, and under what legal/incident conditions?
8. Which cloud database is selected, and does it provide row-level security suitable for an additional isolation layer?
9. What is the mapping between legacy venture, project, business unit and location? Do not decide this by renaming.
10. How are personal workspace billing and organisation workspace billing related?

## 11. Acceptance criteria for architecture approval

- Every protected request resolves explicit workspace context; no default-scope fallback authorizes data access.
- Workspace membership, role binding, resource permission, delegation and share grants are distinct, auditable concepts.
- Human, worker, integration and platform identities cannot impersonate one another.
- All workspace-owned resources have one authoritative owner and enforce tenant boundaries across every data plane.
- Cross-workspace access is explicit, least-privilege, time-bound where appropriate, revocable and testable.
- Platform support access is separate, just-in-time and auditable.
- Migration mapping covers every legacy scoped resource and preserves membership/audit history.
- Negative tenant-isolation tests exist for API, DB, storage, search/graph, queue, cache and model context.
- The execution broker re-checks current authority immediately before side effects.
- Open decisions are resolved or explicitly accepted as release constraints before implementation.

## 12. References and implementation boundary

This architecture extends the proposed canonical domain model and the execution broker design. It reuses the current identity/session and append-only scope-membership foundations but does not claim they already implement workspace authorization.

**No production code, schema migration, route, or policy behaviour is changed by this proposal.** The next implementation milestone, after review, should be a testable workspace identity/membership vertical slice with explicit migration fixtures—not a wholesale replacement of organization/venture scope.
