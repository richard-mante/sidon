# Workspace-neutral authentication: implementation sequence

**Status:** identity/principal decoupling and explicit task/operation scope are implemented. An additive first-class workspace identity registry now maps every legacy organisation to a stable organisation workspace; workspace discovery and desktop discovery integration are implemented. Migration 12 adds canonical workspace membership events and backfills active organisation memberships. Runtime organisation membership changes dual-write; migration 13 and the desktop onboarding now support one personal workspace per active identity. Independent workspace selection is implemented; personal workspace resource operations and workspace-level resource context routing remain outstanding.  
**Evidence baseline:** source inspection of `apps/runtime/src/principal.ts`, `server.ts`, `identity-store.ts`, `organization-store.ts`, `database.ts`, `packages/contracts/src/index.ts`, `packages/contracts/src/organization.ts`, and `apps/desktop/src/app/contracts.ts` on `main` (2026-12-13).

## Why this must be a staged migration

The original authentication/scope coupling has been removed from principal construction. `createRuntimePrincipal(identity, sessionId)` now creates a principal containing only actor, identity and session ID; it does not call `resolveDefaultScope`.

The remaining compatibility and product-model constraints are:

- `auth.me` retains `identity`, nullable `defaultScope` and `sessionId` for existing desktop clients.
- `scopes.list` returns accessible legacy organisation/venture scopes plus a nullable `defaultScope`; an identity with no accessible venture can receive an empty list rather than fail authentication.
- task create/list and operation list require explicit scope payloads and reauthorize the selected scope. They no longer silently infer a default scope.
- the desktop now requests `workspaces.list` alongside legacy `scopes.list`, displays the active organisation workspace and role, and filters venture choices against accessible workspaces. `ScopeResponse.defaultScope` remains for compatibility; the desktop has not yet gained independent workspace selection or a complete zero-workspace flow.
- `workspaceCreateSchema` still requires an `initialVenture`; `workspaces.create` creates an organisation and venture. It is not personal workspace creation.

The remaining migration must preserve old-client compatibility while introducing a distinct workspace model and explicit discovery/selection.

## Target invariants

1. A valid active identity and session authenticate independently of workspace membership.
2. Authentication establishes **who** the principal is; workspace discovery establishes **where** the principal may act. These are separate operations.
3. No protected data operation infers a workspace or legacy organisation/venture from a global default.
4. An empty workspace list is a valid authenticated state. It is not an authentication failure and must lead to an explicit create/join/select experience.
5. Every selected workspace or legacy scope is checked against current membership at request time. Client selection is context, never authority.
6. Existing desktop installations remain compatible during the additive protocol period.
7. Workspace IDs and membership are explicit across database queries, idempotency namespaces, search, graph, files, queues, caches, logs and provider/tool context before public multi-tenant release.

## Phase 0 — freeze and inventory consumers

Before changing the principal, enumerate every runtime use of `principal.defaultScope`, `resolveDefaultScope`, every route with optional scope, and every desktop command that assumes a default. Include tests and native Tauri command argument/response adapters. Record each consumer and its migration owner in the PR checklist.

Do not assume the route audit is exhaustive: repeat the inventory against the current branch and use repository-wide searches plus type checking.

## Phase 1 — additive identity and discovery contracts

**Status: partial.** `auth.me` and `scopes.list` already tolerate a nullable default scope and an empty accessible-scope list. A distinct `workspaces.list` discovery operation and typed workspace response contract are implemented. It returns active workspaces from the canonical membership event stream. Migration 12 backfills existing effective organisation memberships; runtime role changes, organisation creation, scope membership grants/revocations, invitation acceptance, member removal and ownership transfers now append canonical events in the same SQLite transaction as their legacy records.

Add versioned, additive response contracts without removing legacy fields:

- `auth.me`: retain `identity`, `defaultScope`, `sessionId` for the compatibility window; add an explicit identity/session representation that does not require workspace context.
- [x] Add a workspace discovery operation returning an array (including an empty array); it does not return or infer a default selection. A preferred/last-used workspace remains a future client preference, validated against this list.
- preserve `scopes.list` for old clients, but define its empty-membership behaviour explicitly. Do not call a throwing default resolver merely to list scopes.
- add schema tests for zero, one and multiple workspaces; malformed IDs; inaccessible preferred workspace; and compatibility payload parsing.

A protocol-version bump is not automatically required for additive fields, but any changed semantics or new operation must be reflected in the protocol compatibility tests and desktop bridge.

## Phase 2 — make the runtime principal workspace-neutral

**Status: implemented at principal construction.** `RuntimePrincipal` contains only the authenticated actor, immutable identity snapshot and session identity. Workspace/scope selection remains separate. End-to-end regression coverage for a valid identity with zero memberships is still required.

Required regression tests:
- active identity with no memberships authenticates and can call `auth.me`;
- active identity with memberships authenticates without silently selecting one;
- suspended identity and revoked/expired session remain rejected;
- an inaccessible or stale workspace selection is rejected;
- workspace discovery returns an empty list for a valid identity with no memberships;
- membership revocation takes effect on the next protected request.

The identity/session store must remain the source of authentication truth; do not manufacture a default workspace to satisfy the principal type.

## Phase 3 — remove implicit scope from protected operations

**Status: implemented for task create, task list and operation list.** These contracts require explicit scope, and the inspected handlers authorize the supplied scope rather than calling `resolveDefaultScope`. Preserve `assertScopeAccess` during the transition; a future workspace authorizer may replace it only after equivalent tests exist. This does not establish tenant isolation for every other data domain.

Also review task idempotency: namespace keys by authenticated tenant/workspace context (or enforce a globally unique key without cross-tenant existence/replay leakage). A replay from another tenant must not disclose whether a key exists or return another tenant's task.

Migrate conversations, knowledge, agents, procedures and provider utilities in separate vertical slices. Object reads must resolve the object and enforce access before returning metadata or history. Model-provider requests need workspace attribution, data classification, disclosure and quota context before they are exposed to public tenants.

## Phase 4 — desktop empty-workspace and selection flow

**Status: partial.** The Tauri bridge and desktop contracts expose workspace discovery; the header displays the organisation workspace associated with the selected venture. The authenticated empty state can create a personal workspace or an organisation workspace with its first venture. The desktop now has an independent workspace selector in the main header and JARVIS conversation topbar, persists the selected workspace ID locally, and filters venture choices to the selected organisation. A stale or inaccessible saved selection is not silently replaced; the user must choose an accessible workspace. Selecting a personal workspace opens its personal context screen and clears venture-scoped caches. Organisation owners and administrators can create the first venture when a workspace has no venture scope. The client still uses `defaultScope` for initial selection compatibility. Personal resource operations remain outstanding.

- [x] expose workspace discovery as a list without requiring or returning `defaultScope`, and provide an independent desktop workspace selector.
- [x] retain the user's last selected workspace only if it remains in the accessible list; a stale selection is cleared from the active UI without falling back to another workspace.
- [x] offer personal workspace creation to an authenticated identity with no workspace; organisation workspace creation remains a separate flow;
- [x] show an intentional empty state when no workspace is selected, with personal/organisation creation actions; workspace invitations and joining remain outstanding.
- [x] do not silently fall back to the first workspace when a previously selected workspace becomes inaccessible;
- pass explicit selected context to every protected command; workspace selection is separate, but existing venture-scoped commands continue to receive explicit legacy scope.
- [x] clear venture-scoped caches immediately when the selected workspace changes; refresh discovery and clear the active context when the saved workspace is no longer accessible.

Do not remove the legacy `ScopeResponse.defaultScope` until all supported clients have moved to the new contract and compatibility tests prove no remaining consumer.

## Phase 5 — workspace lifecycle and authority

**Status: additive identity registry, canonical membership backfill, organisation membership dual-writes and personal workspace creation implemented.** Migration 11 creates `workspaces` and backfills one organisation workspace per existing `organizations` row, reusing the legacy organisation ID as the workspace ID. Migration 12 creates append-only `workspace_membership_events` and backfills each actor's effective organisation membership and current role from the legacy scope-membership and workspace-role event streams. Migration 13 adds an immutable personal-workspace owner mapping. `workspaces.personal.create` creates one stable, idempotent personal workspace per active authenticated identity, assigns the owner role and writes its canonical membership event in one transaction; discovery returns it without requiring an organisation or venture. Migration 14 adds `workspace_id` to the task record model while preserving existing organisation/venture task references and idempotency semantics. Existing tasks are mapped to their organisation workspace ID; personal tasks use the same table with null organisation/venture references. `workspace.tasks.create` and `workspace.tasks.list` are owner-only for personal workspaces, and the desktop personal home can capture and list those tasks. Migration 15 permits the queued/completed lifecycle and adds append-only task status history; owners can complete and reopen personal tasks, with every transition recorded transactionally. Migration 16 adds append-only before/after edit history and an owner-authorized update route for personal task titles and descriptions. Migration 17 adds reversible task archiving while preserving task, status and edit histories; owners can archive and restore tasks without deleting records. The backfill preserves role-grant provenance and treats an active venture membership as membership in its parent workspace, consistent with existing scope authorization. Each numbered migration is applied transactionally through the migration runner; workspace identity fields and legacy mappings are immutable, and workspace and membership history is retained. Workspace discovery reads the canonical membership event stream. Runtime membership and role mutation paths dual-write in the same transaction as legacy records, preserving current venture authorization while canonical workspace discovery is authoritative for workspace listing.

The legacy scope-membership and workspace-role stores remain authoritative for venture-scoped authorization, while canonical workspace membership is maintained transactionally for discovery. Personal workspace membership changes, conversations, knowledge, files, task deletion/comments/reminders, and a full canonical authorization cutover remain outstanding. The current `workspaces.create` contract remains organisation-plus-initial-venture and founder-only. Keep organisation, business profile, venture and workspace as distinct concepts.

Founder-only guards on organisation, venture, membership, agent profile and assignment routes must be replaced through a central, typed authorization service—not by deleting guards or widening access. Platform support access must be separately scoped, time-bound, justified and audited.

## Release gates

- [ ] Repository-wide consumer inventory reviewed.
- [ ] Identity authenticates with zero workspaces.
- [ ] Workspace discovery is separate and returns zero-or-more results.
- [ ] Protected task/operation routes reject omitted context.
- [ ] Cross-tenant IDOR and idempotency replay tests pass.
- [ ] Membership revocation is enforced on the next request.
- [ ] Desktop supports zero, one and many workspaces without implicit fallback.
- [ ] Tauri bridge, runtime protocol and contracts pass typecheck/build/tests.
- [ ] Search, graph, knowledge, files, queues, caches, logs and model/tool contexts are tenant-scoped.
- [ ] Migration and rollback are tested against a copy of an existing SQLite database.
- [ ] CI executes the relevant jobs successfully; a runner-allocation failure is not a passing test result.
- [ ] Security review signs off before public multi-tenant release.

## Explicitly not done by this document

No runtime principal, database schema, API route, desktop UI, Tauri command, or test has been changed. This is a source-grounded implementation sequence intended to prevent a partial change from authenticating users but leaving implicit cross-tenant scope behaviour behind.
