# Workspace-neutral authentication: implementation sequence

**Status:** implementation plan, not an approved migration or implemented runtime behaviour.  
**Evidence baseline:** source inspection of `apps/runtime/src/principal.ts`, `server.ts`, `identity-store.ts`, `organization-store.ts`, `database.ts`, `packages/contracts/src/index.ts`, `packages/contracts/src/organization.ts`, and `apps/desktop/src/app/contracts.ts` on `main`.

## Why this must be a staged migration

The current authenticated principal is not identity-only. `createRuntimePrincipal` immediately calls `resolveDefaultScope`; that resolver searches active ventures and throws `NO_ACCESSIBLE_VENTURE` when none is available. Socket authentication therefore depends on a venture membership existing.

The coupling continues through the protocol and desktop client:

- `auth.me` returns `identity`, `defaultScope` and `sessionId`.
- `scopes.list` returns `scopes` and a mandatory `defaultScope`, and itself calls the throwing resolver.
- task create/list and operation list accept omitted scope and silently resolve the actor's default venture.
- the desktop `ScopeResponse` requires `defaultScope`; refresh selects the preferred scope, previous scope, server default, then first scope.
- the current `workspaceCreateSchema` requires an `initialVenture`; the runtime's `workspaces.create` creates an organisation and venture under founder-only authority. It is not personal workspace creation.

Removing default scope in one place would break the client and could leave protected operations with implicit tenant selection. The migration must be additive first.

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

Add versioned, additive response contracts without removing legacy fields:

- `auth.me`: retain `identity`, `defaultScope`, `sessionId` for the compatibility window; add an explicit identity/session representation that does not require workspace context.
- add a workspace discovery operation returning an array (including an empty array) and an optional preferred/last-used workspace only when that preference is valid and accessible.
- preserve `scopes.list` for old clients, but define its empty-membership behaviour explicitly. Do not call a throwing default resolver merely to list scopes.
- add schema tests for zero, one and multiple workspaces; malformed IDs; inaccessible preferred workspace; and compatibility payload parsing.

A protocol-version bump is not automatically required for additive fields, but any changed semantics or new operation must be reflected in the protocol compatibility tests and desktop bridge.

## Phase 2 — make the runtime principal workspace-neutral

Change principal construction to include only the authenticated actor, immutable identity snapshot and session identity. Do not eagerly resolve a workspace. Keep workspace/scope selection in request context and authorization helpers.

Required regression tests:
- active identity with no memberships authenticates and can call `auth.me`;
- active identity with memberships authenticates without silently selecting one;
- suspended identity and revoked/expired session remain rejected;
- an inaccessible or stale workspace selection is rejected;
- workspace discovery returns an empty list for a valid identity with no memberships;
- membership revocation takes effect on the next protected request.

The identity/session store must remain the source of authentication truth; do not manufacture a default workspace to satisfy the principal type.

## Phase 3 — remove implicit scope from protected operations

Make scope explicit for task create/list and operation list first. Missing scope should return a stable validation/context-required error, not invoke `resolveDefaultScope`. Preserve `assertScopeAccess` during this transition; a future workspace authorizer may replace it only after equivalent tests exist.

Also review task idempotency: namespace keys by authenticated tenant/workspace context (or enforce a globally unique key without cross-tenant existence/replay leakage). A replay from another tenant must not disclose whether a key exists or return another tenant's task.

Migrate conversations, knowledge, agents, procedures and provider utilities in separate vertical slices. Object reads must resolve the object and enforce access before returning metadata or history. Model-provider requests need workspace attribution, data classification, disclosure and quota context before they are exposed to public tenants.

## Phase 4 — desktop empty-workspace and selection flow

Update the Tauri command bridge and desktop contracts together:

- represent workspace discovery as a list plus optional selection; never require `defaultScope`;
- retain the user's last selected workspace only if it remains in the accessible list;
- show an intentional empty state when the list is empty, with create/join actions only when the caller is authorised;
- do not silently fall back to the first workspace when a previously selected workspace becomes inaccessible;
- pass explicit selected context to every protected command;
- clear cached workspace data immediately when selection changes or membership is revoked.

Do not remove the legacy `ScopeResponse.defaultScope` until all supported clients have moved to the new contract and compatibility tests prove no remaining consumer.

## Phase 5 — workspace lifecycle and authority

The current `workspaces.create` contract is organisation-plus-initial-venture and founder-only. Do not relabel it as personal workspace creation. Introduce explicit workspace lifecycle operations and ownership/membership rules only after the workspace storage model and migration are reviewed. Keep organisation, business profile, venture and workspace as distinct concepts.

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
