# Runtime Route Authorization Audit

**Status:** Source-inspected implementation inventory; updated after workspace identity and membership changes on 2026-12-13  
**Audit date:** 2026-12-13  
**Scope:** `apps/runtime/src/server.ts`, `principal.ts`, `organization-store.ts`, `identity-store.ts`, and runtime database migration wiring  
**Related:** [Workspace authorization](workspace-authorization.md), [Permission catalogue](authorization-permission-catalogue.md), [Execution broker](execution-broker-architecture.md), [Domain reconciliation](../discovery/domain-reconciliation.md)

> This is a bounded source audit, not a penetration test or proof that every store-level invariant has been tested. “No route-level permission check visible” means exactly that; it does not assert that a called store function has no internal checks. All findings must be revalidated against tests and call sites before code changes.

## 1. Executive summary

The runtime router currently exposes **68 switch cases** (including the repeated `health.get` case in authenticated and unauthenticated handlers). Protected operations are dispatched only after the local socket handshake has authenticated a session and constructed a `RuntimePrincipal`. The principal constructor immediately resolves a default organisation/venture scope.

Most domain routes use `assertScopeAccess` against an organisation/venture pair. This is a meaningful current access check, but it is not the proposed public workspace authorization model: there are no workspace membership/role bindings in the inspected principal contract, and the route layer does not consistently express a typed permission on a resource.

The most important findings:

1. **Authentication is now workspace-neutral.** `RuntimePrincipal` contains actor identity and session only; principal creation does not resolve a default venture. Session validation still rejects inactive identities. Workspace discovery and selection happen after authentication.
2. **Legacy resource APIs require explicit scope.** `tasks.create`, `tasks.list`, and `operations.list` validate the supplied organisation/venture scope and do not resolve a default. `scopes.list` and `auth.me` retain nullable `defaultScope` only for compatibility. Personal task routes instead require an explicit `workspaceId` and verify active personal ownership.
3. **Some administration remains founder-specific.** Organisation and organisation-plus-venture creation, scope membership changes, agent profile creation and agent assignment create/decide still require `founder:local`. Personal workspace creation is self-service for an authenticated active identity; workspace role, invitation, membership and owner-transfer operations have dedicated checks.
4. **Identity administration has a different authorization surface.** Identity list/status/credential-reset routes pass the principal actor to store functions but do not call the shared scope guard in the route. Their store-level authorization needs an explicit test and documented permission mapping.
5. **Conversation and operation object routes resolve the object first, then perform legacy scope visibility.** This is preferable to trusting a client scope, but the helper naming is inconsistent and no resource-level permission is visible.
6. **Model-provider routes are authenticated at the socket/session boundary but have no workspace/data-class context in their route payload.** They need account/workspace attribution, provider disclosure, quota and data-class policy before public multi-tenant use.
7. **Workspace creation paths are now distinct.** `workspaces.create` still creates an organisation and initial venture under founder authority. `workspaces.personal.create` creates one identity-owned personal workspace; personal tasks are available through separately authorized workspace task routes.

No production code was changed by this audit.

## 2. Authentication and principal construction

### Observed flow

The authenticated socket handshake:
1. validates the local runtime capability;
2. resolves the session token with `resolveAuthenticatedSession`;
3. constructs a principal with `createRuntimePrincipal(db, session.identity, session.sessionId)`;
4. returns a generic `PRINCIPAL_UNAVAILABLE` and closes the socket if principal construction throws.

The principal contains only:
- actor type `founder | human`;
- actor ID;
- authenticated identity record;
- session ID.

`createRuntimePrincipal` does not resolve a workspace or venture. Authentication is therefore workspace-neutral: an active identity can establish a runtime principal without current venture membership. This closes the earlier principal-construction coupling. Legacy operations still use the organisation/venture scope model, so workspace-neutral authentication does not yet provide personal-workspace functionality.

### Required target change

Separate the concerns:
- **Authentication:** prove the account/session is active and valid; do not require an existing venture or workspace.
- **Workspace discovery:** return the workspaces the principal may access.
- **Workspace selection:** accept an explicit selector for a request or a separately managed UI preference.
- **Authorization:** resolve membership, resource ownership, permissions and policy on every protected operation.

The principal should be workspace-neutral. A selected workspace must not become a permanent authority claim embedded in a long-lived session.

## 3. Route inventory and proposed permission mapping

Legend:
- **Legacy scope**: route calls `assertScopeAccess` or an object-visibility helper backed by it.
- **Founder-only**: route calls `requireFounderActor`.
- **Implicit default**: route may choose `resolveDefaultScope` when caller omits scope.
- **Review store**: route delegates to store-specific actor checks; verify these separately.
- **Account-level**: no workspace scope is expected, but authentication, account security, rate limits and audit still apply.
- **Provider utility**: authenticated at socket boundary; workspace/data attribution and provider policy need design.

### Authentication and identity

| Route | Source-observed route guard | Proposed authorization |
|---|---|---|
| `auth.me` | Authenticated principal required by socket handler | Account self-read; return accessible workspace summaries separately; avoid presenting default scope as authority. |
| `auth.logout` | Revokes current session | Account self-action; idempotent, audited. |
| `auth.status` | Unauthenticated handler | Public bootstrap-state response only; rate-limit and avoid leaking configuration. |
| `auth.bootstrap` | Unauthenticated handler; bootstrap store controls first founder setup | One-time installation bootstrap, atomic single-use and disabled after completion. |
| `auth.login` | Unauthenticated handler; identity credential check | Account authentication, abuse/rate controls and session lifecycle. |
| `identities.create` | Legacy scope check; initial scope membership is provisioned using local founder authority | Replace with invitation/account onboarding; workspace membership is a separate operation and must not be silently granted from a legacy scope payload. |
| `identities.list` | Principal passed to identity store; no route-level scope check | Account administration permission or self-only listing; verify store-level checks and add tests. |
| `identities.set-status` | Principal passed to identity store; no route-level scope check | Account security administration; require explicit permission, step-up, reason, session revocation and audit. |
| `identities.reset-credential` | Principal passed to identity store; no route-level scope check | Self-service recovery or separately authorized administrator reset; require step-up/recovery proof and notify affected account. |

### Operations and tasks

| Route | Source-observed route guard | Proposed authorization |
|---|---|---|
| `operations.create` | Explicit legacy scope check | `operation.create` on workspace/project resource; explicit workspace context. |
| `operations.list` | Requires explicit scope and checks `operation.read` | Keep explicit scope authorization; workspace-level operation support remains future work. |
| `operations.get` | Loads operation then uses `assertConversationVisible` helper against stored operation scope | Rename/use a generic resource visibility helper; then check `operation.read`. |
| `operations.history` | Loads operation then `assertOperationVisible` | `operation.history.read`; object owner resolved server-side. |
| `operations.classify` | Loads operation, legacy scope visibility, then writes classification | Separate read and classify/update permissions; audit classification actor and version. |
| `operations.transition` | Loads operation, legacy scope visibility; only allows a restricted set of manual transition targets | Separate transition permission; keep governed transitions out of direct manual route; enforce concurrency and audit. |
| `tasks.create` | Requires explicit scope; checks `task.create`; idempotency lookup is scoped by organisation/venture | Keep explicit scope authorization; task rows now include the canonical workspace ID while preserving venture-level idempotency. |
| `tasks.list` | Requires explicit scope; checks `task.read` | Keep explicit venture scope; workspace-owned personal tasks use the separate routes below. |
| `workspace.tasks.create` | Requires a personal workspace ID; verifies active workspace, immutable owner mapping and current owner membership; creates within the same transaction | Extend to workspace-level task permissions only after shared resource authorization is defined. |
| `workspace.tasks.list` | Requires a personal workspace ID; verifies active workspace, immutable owner mapping and current owner membership | Extend to workspace-level task permissions only after shared resource authorization is defined. |
| `workspace.tasks.status.set` | Requires a personal workspace ID; verifies owner access and appends status history in the same transaction | Extend to shared task transition permissions and governed status policies. |
| `workspace.tasks.update` | Requires a personal workspace ID; verifies owner access and appends immutable before/after edit history | Extend to shared task update permissions and governed field-level policies. |

### AI workforce and assignments

| Route | Source-observed route guard | Proposed authorization |
|---|---|---|
| `agents.create` | Founder-only plus legacy scope check | `worker.install` / `worker.configure`; bounded to workspace and approved capabilities. |
| `agents.list` | Legacy scope check | `worker.read` in explicit workspace/resource scope. |
| `agents.get` | Legacy scope check plus profile scope comparison | `worker.read`; resolve canonical owner and profile version. |
| `agents.assignments.create` | Founder-only plus legacy scope check | `worker.delegate` / `assignment.create`; require delegation grant and ensure worker authority is bounded by grantor. |
| `agents.assignments.list` | Legacy scope check | `assignment.read` on explicit workspace/project. |
| `agents.assignments.history` | Legacy scope check plus assignment scope equality | `assignment.history.read`; verify assignment owner before reading event history. |
| `agents.assignments.decide` | Founder-only plus legacy scope check | Human permission to approve/reject assignment; separate requester and approver where risk requires; no AI self-approval. |

### Procedures

| Route | Source-observed route guard | Proposed authorization |
|---|---|---|
| `procedures.create` | Legacy scope check | `procedure.create` on workspace. |
| `procedures.list` | Legacy scope check | `procedure.read` on workspace. |
| `procedures.get` | Legacy scope check | `procedure.read` on resource owner workspace. |
| `procedures.history` | Legacy scope check | `procedure.history.read`; verify version and venture scope consistently. |
| `procedures.review` | Legacy scope check; reviewer actor recorded | `procedure.review`; reviewer eligibility and separation of duties. |
| `procedures.publication-requests` | Legacy scope check | `procedure.publication.read`; workspace-level visibility. |
| `procedures.publication-request` | Legacy scope check | `procedure.publish.request`; digest the exact immutable version. |
| `procedures.publication-decide` | Human actor-type check plus legacy scope check | `procedure.publish.approve`; exact payload digest, independent approver and current authority. |
| `procedures.transition` | Legacy scope check; blocks direct transition to published | `procedure.lifecycle.update`; preserve governed publication path. |

### Conversations

| Route | Source-observed route guard | Proposed authorization |
|---|---|---|
| `conversations.create` | Legacy scope check | `conversation.create` in explicit workspace/project context. |
| `conversations.list` | Legacy scope check | `conversation.read`; apply participant/resource visibility, not just workspace membership. |
| `conversations.get` | Loads conversation then calls `assertOperationVisible` helper against stored scope | Use generic resource visibility and `conversation.read`; helper naming should not imply operation-only semantics. |
| `conversations.messages.list` | Loads conversation then legacy conversation visibility helper | `conversation.message.read`; apply conversation participant/visibility rules. |
| `conversations.messages.create` | Loads conversation then legacy conversation visibility helper | `conversation.message.create`; validate participant rights and message classification. |
| `conversations.reply` | Loads conversation/context then legacy conversation visibility helper before model response | `conversation.reply`; retrieval and model context must remain within authorized workspace and conversation visibility. |

### Knowledge

| Route | Source-observed route guard | Proposed authorization |
|---|---|---|
| `knowledge.documents.create` | Human actor-type check plus legacy scope check | `knowledge.create`; enforce source ownership, data classification and ingestion provenance. |
| `knowledge.sources.list` | Legacy scope check | `knowledge.source.read`; only expose sources visible to caller. |
| `knowledge.search` | Legacy scope check | `knowledge.search`; enforce tenant and resource visibility inside retrieval query, not post-filter only. |
| `knowledge.entities.create` | Human actor-type check plus legacy scope check | `knowledge.entity.create`; require canonical entity write permission. |
| `knowledge.entities.list` | Legacy scope check | `knowledge.entity.read`; apply visibility and provenance filters. |
| `knowledge.claims.create` | Human actor-type check plus legacy scope check | `knowledge.claim.create`; preserve evidence/source reference. |
| `knowledge.claims.list` | Legacy scope check | `knowledge.claim.read`; filter by authorized source/resource scope. |
| `knowledge.claims.review` | Human actor-type check plus legacy scope check | `knowledge.claim.review`; reviewer permission and provenance. |
| `knowledge.graph.get` | Legacy scope check | `knowledge.graph.read`; constrain nodes, edges and derived claims to authorized source/resource visibility. |
| `knowledge.documents.list` | Legacy scope check | `knowledge.document.read`; explicit workspace context. |
| `knowledge.documents.get` | Loads document and performs legacy visibility check in route path | `knowledge.document.read`; verify actual document owner before returning source/chunk details. |

### Model/provider utilities

| Routes | Source-observed route guard | Proposed authorization |
|---|---|---|
| `models.nvidia.embeddings`, `models.nvidia.rerank`, `models.nvidia.document.parse`, `models.nvidia.vision.analyze`, `models.nvidia.safety.classify`, `models.nvidia.structured.predict`, `models.nvidia.pii.detect`, `models.nvidia.scientific.analyze`, `models.nvidia.bnr.enhance` | No workspace/resource guard visible in route case; route is still reached through authenticated socket principal | Treat as model inference/data processing, not business-tool side effects. Attribute usage to account/workspace, apply provider disclosure, data-class eligibility, quotas/cost ceilings, payload limits and secret handling. Never allow arbitrary external URL fetch through these utilities. |
| `models.ollama.status`, `models.ollama.list` | No workspace/resource guard visible in route case; authenticated socket principal required | Device/runtime capability; expose only local device inventory and enforce local runtime trust. |
| `health.get` | Health response in both authenticated and unauthenticated handlers | Minimal health information only; do not expose tenant or sensitive runtime state. |

### Legacy workspace/scope administration

| Route | Source-observed route guard | Proposed authorization |
|---|---|---|
| `workspaces.create` | Founder-only; delegates to `createWorkspaceWithVenture` | Replace legacy coupling with personal/organisation workspace creation and an authenticated owner membership in one transaction. |
| `organizations.create` | Founder-only | `organisation.create` or workspace owner/admin permission; organisation remains distinct from tenant. |
| `ventures.create` | Founder-only | `venture.create` / project-context permission within the selected workspace. |
| `scopes.list` | Lists accessible legacy scopes and returns implicit default | Replace with `GET /me/workspaces` plus explicit workspace selection; default is UI preference only. |
| `scope.membership.set` | Founder-only; accepts actor, organization and optional venture | Retire as a public membership API; replace with invitation, acceptance, role binding, suspension and revocation workflows. |

## 4. Cross-cutting route findings

### 4.1 Authentication gate versus workspace gate

The socket handler ensures a session principal exists before calling the protected `handle` function. This is an authentication gate, not a workspace permission system. Provider utility routes also pass through this gate even though their case bodies do not inspect the principal.

The unauthenticated handler is limited to health/bootstrap/login/status paths in the inspected source. Do not confuse absence of an in-case actor check with absence of the outer session requirement.

### 4.2 Object lookup ordering

For operations and conversations, the router generally loads the object, then checks its stored organisation/venture scope. This avoids treating a caller-supplied scope as proof of ownership. Preserve this property in workspace migration:
- resolve resource owner from authoritative storage;
- authorize against the owner workspace or a valid explicit share;
- return a non-enumerating not-found response when access is denied.

### 4.3 Idempotency

The task creation route queries `tasks` by `idempotency_key` before determining whether the existing row belongs to the caller's scope. It does compare the stored organization/venture and task fields before returning a replay or conflict. During public multi-tenant migration:
- make idempotency namespace include workspace and principal/operation context as appropriate;
- do not reveal whether another tenant has used a key;
- ensure the same key cannot cause a cross-tenant replay;
- retain provider-side idempotency for external effects separately from local request idempotency.

### 4.4 Store-level authorization is not fully resolved

The identity administration functions and other store functions may enforce additional actor checks. This audit does not infer their absence from route code. Before implementation, inspect and test each store-level guard and make the authoritative permission boundary explicit rather than relying on scattered hidden checks.

### 4.5 Model inference is a distinct policy surface

Model calls do not perform the same kind of external business mutation as sending an email, issuing an invoice or refunding a payment. They still transmit/process potentially sensitive data and can incur cost. They need data classification, provider selection/consent, workspace attribution, quota, rate limits, retention policy and audit. Keep inference routing separate from the governed business-action broker.

## 5. Proposed remediation order

### P0 — remove authentication/scope coupling without weakening existing authorization
1. **Completed:** `RuntimePrincipal` is workspace-neutral and no longer contains `defaultScope`.
2. **Completed at principal construction:** an active account can establish a principal without venture membership; end-to-end sign-in for a no-workspace identity still needs a dedicated integration regression test.
3. **Completed:** `workspaces.list` returns accessible first-class workspaces from canonical membership events without selecting a default; `scopes.list` remains for legacy venture clients.
4. **Completed for inspected routes:** `tasks.create`, `tasks.list`, and `operations.list` require explicit scope payloads and authorize that scope; they do not silently resolve a default.
5. Keep any UI last-selected scope as a convenience only; server must revalidate it for every request.

### P1 — establish shared authorization contracts
1. Define typed principal/actor/delegation context and workspace selector in contracts.
2. Add a central authorization service for workspace membership, role bindings, resource owner and share grants.
3. Define stable permission keys and reason codes from the permission catalogue.
4. Migrate route groups one at a time behind feature flags; do not add ad hoc permission checks route-by-route without a shared service.
5. Keep current scope checks as compatibility constraints until each route has equivalent or stricter workspace enforcement.

### P2 — migrate high-value route groups
1. Workspace/account discovery and membership.
2. Tasks and operations.
3. Conversations and knowledge retrieval.
4. Agent profiles, assignments and service-principal delegation.
5. Procedures and exact-payload approval.
6. Provider utilities with workspace attribution, data classification and cost policy.

### P3 — data and execution safety
1. Add workspace ownership to records via additive migrations and deterministic mapping.
2. Add composite constraints and cross-tenant negative tests.
3. Add workspace filters to search, graph, file metadata, queues and caches.
4. Connect every consequential provider side effect to the execution broker.
5. Add current membership/delegation/policy re-check before dispatch.

## 6. Required test matrix before changing routes

| Test | Expected outcome |
|---|---|
| Valid account with no workspace membership logs in | Authentication succeeds; workspace list is empty; protected workspace route denies |
| Account belongs to multiple workspaces | Explicit selection returns only authorized workspace data |
| Task/operation request omits workspace/scope | Validation/context error; no implicit fallback |
| Caller changes workspace selector but keeps foreign resource ID | Denied with non-enumerating response |
| User is member but lacks resource permission | Denied |
| Founder-only local actor assumptions are removed | Delegated workspace owner/admin can perform only granted actions; ordinary member cannot |
| Workspace membership revoked while queued task exists | Next protected read/dispatch re-check denies or safely suspends |
| Conversation participant removed | Messages and model context are no longer available |
| Knowledge source revoked | Search/vector/graph/cache cannot surface its content |
| Task idempotency key exists in another workspace | No cross-tenant replay or existence leak |
| Provider utility processes data | Correct workspace attribution, data-class rule, provider disclosure, quota and audit |
| Integration/worker attempts an action outside delegated scope | Denied; no provider call occurs |
| Procedure approval payload or policy changes | Approval is invalidated and must be re-evaluated |

## 7. Source files inspected

- `apps/runtime/src/server.ts` — route switch, local socket handshake, session resolution, request dispatch.
- `apps/runtime/src/principal.ts` — workspace-neutral actor, identity and session principal.
- `apps/runtime/src/organization-store.ts` — organization/venture records, scope membership events, access checks, default scope and founder-only creation.
- `apps/runtime/src/identity-store.ts` — account identities, status, credentials and session lifecycle.
- `apps/runtime/src/database.ts` — numbered SQLite migrations 1–16 and migration runner.

The original route inventory counted 68 switch cases and is stale. A fresh source scan on 2026-12-13 found 89 route cases, including workspace discovery, personal workspace creation and personal task lifecycle operations. Re-run this inventory after every route refactor.

## 8. Implementation boundary

This document records a source-inspected route surface and migration risks; it is not proof that every persistence query or downstream provider is tenant-isolated. Since the original audit, principal construction has become workspace-neutral and task creation/listing plus operation listing now require explicit legacy scope. Those changes do not establish a first-class workspace entity or complete tenant isolation across all data and provider paths.


## 9. Updated desktop and route compatibility audit (2026-12-13)

The desktop remains coupled to legacy organisation/venture scope, but the runtime changes have progressed beyond the original audit.

Verified current client dependencies:
- `apps/desktop/src/app/contracts.ts` defines `ScopeRef`, `Scope`, and `ScopeResponse = { scopes, defaultScope }`.
- `WorkspaceHeader` presents the selected venture as the active venture selector; the UI does not yet represent first-class workspace selection.
- `workspaceCreateSchema` still requires `initialVenture`; `workspaces.create` still creates an organization and its initial venture. This is not personal-workspace creation.
- The desktop has no completed first-class zero-workspace onboarding and workspace-discovery flow.

Verified current runtime behaviour:
- `RuntimePrincipal` contains actor, identity and session ID only; it does not resolve a default scope.
- `auth.me` and `scopes.list` preserve nullable legacy `defaultScope` for compatibility. `scopes.list` can return an empty array.
- `taskCreateSchema` and `taskListSchema` in `packages/contracts/src/index.ts` require a strict `scope`; the runtime task handlers authorize that explicit scope.
- `operations.create` and `operations.list` authorize explicit scope. Object-based operation reads and mutations load the object, derive its stored scope and reauthorize it.
- Agent, procedure, conversation and knowledge route groups inspected require explicit scope and workspace permission checks. Object-based conversation and knowledge reads additionally check the stored object's scope before returning data.
- Workspace membership, invitations and ownership-transfer routes have dedicated server-side checks and store-level invariants.

Provider utility boundary:
- The `models.nvidia.*` and `models.ollama.*` utility routes are authenticated by the runtime session but do not currently accept a workspace selector or enforce workspace-level model permissions, attribution, data classification, quota, consent/disclosure or per-workspace audit.
- These routes are not the same as governed business-action dispatch, but they can process sensitive input and incur cost. Do not expose them as a public multi-tenant API until inference policy and attribution are implemented.

### Remaining migration sequence

1. Define a distinct workspace entity and workspace discovery contract. Keep personal workspace, organisation, business profile and venture as separate concepts.
2. Add a migration that maps existing organization/venture records without changing their IDs or breaking existing memberships, procedures, tasks, conversations, knowledge, agent profiles or idempotency namespaces.
3. Introduce workspace membership and resource scope contracts without weakening existing legacy `assertScopeAccess` checks.
4. Update desktop state and the Tauri bridge for zero, one and many workspaces; clear cached data on selection change or revocation.
5. Migrate each data domain with composite tenant keys, non-enumerating object reads, cross-tenant negative tests and rollback coverage.
6. Add workspace-attributed inference policy: data classification, provider allowlist/consent, quotas, rate limits, retention, and audit before any provider request.
7. Only remove legacy default-scope response fields after supported clients have migrated.

### Acceptance gates

- Authenticated identities with no workspace can reach account-level settings and an explicit onboarding state.
- Workspace discovery returns only accessible workspaces and supports an empty result.
- Switching or revoking a workspace clears cached data and does not leak content from the previous selection.
- Every data-bearing route derives or validates resource scope server-side; client-supplied IDs never grant access.
- Provider utility calls are attributed to a workspace and pass data-handling and cost policy before dispatch.
- Existing SQLite data survives forward migration and rollback rehearsal.
- CI passes the relevant tests, typechecks and builds before public multi-tenant release.

