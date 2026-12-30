# 2026-12-15 — Founder-managed repository grant revocation

## Context

Continued the project-scoped repository research work on PR #189
(`implementation/project-scoped-agent-repository-assignments`). The runtime
already had an append-only `revokePermissionGrant` store operation, but the
application did not expose it to agent management.

## Implemented

- Added `agents.repository-grants.list` to return repository grant status for
  an agent in the selected venture. Results are limited to grant references on
  that agent profile and include project ID, grant version, expiry, and
  active/revoked/expired status.
- Added `agents.repository-grants.revoke`. It requires the local founder,
  checks agent-management permission, verifies that the grant reference belongs
  to the selected agent, and checks the grant's exact project scope and
  repository read/inventory tool set before revocation.
- Revocation appends an audit event through the existing policy store. It does
  not delete the grant, rewrite the immutable agent profile, or change the
  repository root registration.
- Added Tauri commands and an agent profile inspector section showing grant
  status and expiry. The founder can explicitly confirm and revoke an active
  grant. Other users can inspect status but cannot revoke it.
- Added runtime coverage for listing active status, founder revocation,
  persisted audit history, post-revocation status, and repeated-revocation
  rejection.

## Security boundaries

- Revocation is scoped by organization, venture, agent, project, grant ID, and
  grant version.
- The runtime independently verifies the grant's subject and project; UI
  filtering is not an authorization boundary.
- Only the local founder actor can perform revocation.
- Permission history remains append-only.
- The agent profile retains its historical grant reference; policy evaluation
  sees the revoked event and must no longer authorize the grant.

## Verification status

The changes are committed to the PR branch. Tests, TypeScript checks, Rust
checks, and desktop builds have **not** been executed in this environment.
Do not describe this feature as verified until those checks have actually run.

## Remaining work

1. Run the focused runtime server tests, then runtime typecheck/build.
2. Run desktop TypeScript/build and native Rust checks.
3. Add a founder renewal/reissue flow that creates a new immutable grant version
   or a new grant reference without reactivating a revoked grant.
4. Verify that a queued or running repository invocation is stopped by the
   policy check after grant revocation, including the timing boundary around an
   in-flight tool invocation.
5. Review the full PR stack (#185–#189) in dependency order before merging.

## Follow-up: grant version renewal regression coverage

A further review of `apps/runtime/src/policy-store.ts` confirmed that the existing
versioned grant store already supports safe renewal: a founder-issued higher
version is immutable, the previous active version receives an append-only
`revoked` event, and the new version receives its own `issued` event. A
revoked version is not reactivated.

Added a focused policy-store test that checks the complete event sequence,
founder attribution, the supersession reason, continued policy matching through
the new version, and the immutable-row update trigger. This is regression
coverage for the store contract, not yet a desktop renewal workflow.

The test has been authored but has **not** been executed. The end-to-end
founder renewal action and UI remain outstanding.
