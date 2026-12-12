# Local identity and authenticated sessions

## Purpose

SIDON uses distinct authenticated human identities to attribute consequential actions and enforce separation of duties. These records are security principals and audit identities, not employee or personnel-management records.

A local founder identity provisions additional human identities. Each new identity receives membership in the currently selected venture only. The founder can later grant or revoke other scope memberships through the organization control plane.

## First-run bootstrap

- The first native-host-authenticated request may create exactly one founder account.
- The founder account keeps the stable actor ID `founder:local`, preserving existing workspace and audit ownership.
- Bootstrap is one-time and transactional. A second bootstrap attempt is rejected.
- Email is normalized to lowercase and used as the login identifier.
- Passwords must be 12–128 characters. Password material is never stored in plaintext.

## Credential and session handling

- Passwords are hashed with Node's scrypt using a fresh random 16-byte salt and a 64-byte derived digest.
- Failed sign-in attempts are recorded append-only and limited to ten failures per email in a rolling 15-minute window.
- A successful login issues a 256-bit random session token with a 12-hour lifetime.
- Only the SHA-256 digest of a session token is stored in SQLite. The raw token stays in the native host's memory and is not returned to the renderer or persisted to disk.
- Each native-host IPC connection presents both the per-launch host capability and the session token. The runtime resolves the token to an active identity at handshake and revalidates the same session before every subsequent request on that connection. A revoked, expired or suspended session receives `SESSION_INVALID` and the socket is closed.
- Logout and graceful native-host shutdown append a revocation event. After an abrupt process termination, a session can remain in the database until its 12-hour expiry, but its raw token is lost with native-host memory. Expired or revoked sessions are rejected at handshake and on every request over an already-open connection. A request already executing when revocation occurs is not pre-empted; subsequent requests are rejected.
- Identity-status history, session records/events, login-attempt history and credential event metadata are append-only. The current password hash is replaceable; old hashes are not retained. Founder-controlled human credential reset and account suspension are implemented.

## Runtime authorization

- The runtime derives actor ID and actor type from the resolved session. Renderer payloads cannot select an actor, reviewer, approver or timestamp.
- The local founder alone can create workspaces, administer memberships and provision additional human identities.
- A newly provisioned human identity is granted membership only in the selected venture. Scope checks still run on every request.
- Human identities cannot administer workspaces, memberships or other identities.
- Human-initiated operations are attributed with source `human`; founder actions retain source `founder`.
- Permission subjects support the human actor type so later policy grants can be scoped to authenticated users.

## Separation of duties

For a procedure version:
1. The author cannot review or approve their own version.
2. The reviewer cannot approve the same version.
3. A separate authenticated identity may approve a reviewed version.
4. Publication requires an author-created, expiring request bound to the immutable procedure content digest and a separate authenticated human decision. The author, requester and reviewer cannot approve. The runtime records the approval against the exact request digest and publishes atomically; the renderer cannot supply a `humanApproval` flag or actor claim.

The desktop supports signing out and signing in as another identity to perform independent review and approval. The runtime is the authority; UI checks are only affordances.

## Current limitations and follow-up

- Only one account is active in a desktop runtime at a time. Switching accounts requires sign-out and sign-in.
- Initial credentials are provisioned by the founder and shared out of band; SIDON does not send invitations or email.
- Multi-factor authentication, founder credential recovery, OS keychain integration and device/session administration are not yet implemented. Human credential reset, account suspension and active-session revocation are implemented.
- Venture membership currently controls access to the operation and procedure surfaces. Fine-grained reviewer/approver permission grants must be integrated with the policy engine before external side effects or autonomous execution are enabled.
- A compromise of the same operating-system user remains outside the current isolation boundary. The session token is protected from the renderer, but not from a fully compromised local account or native host.

These limitations do not authorize bypassing approval or permission controls. Agent execution, tool side effects and model calls remain disabled until the broader control plane is integrated and tested.


## Founder-controlled identity suspension

The local founder may suspend or reactivate provisioned human identities. The local founder identity itself is protected from this operation.

- Status changes are appended to the identity status event ledger; identity records are never updated or deleted.
- Suspending an identity atomically appends revocation events for every session whose latest event is still `issued`.
- Authentication rejects suspended identities, and session resolution rejects revoked sessions.
- Reactivation changes only the identity status. It never restores revoked sessions; the user must sign in again to receive a new session.
- The runtime derives the actor from the authenticated native-host session. Renderer-supplied actor IDs are not accepted.
- Every status change requires a bounded, non-empty reason and is recorded with the founder actor and runtime timestamp.

This control currently provides account-level suspension and revocation of persisted sessions. MFA, founder credential recovery, OS keychain integration, simultaneous desktop sessions and fine-grained reviewer/approver grants remain separate work.


## Versioned credential reset and rotation

The local founder can reset credentials for provisioned human identities. The founder credential is not reset through this administrative path.

- The current credential is stored as a scrypt hash with an independent salt; plaintext passwords are never persisted. Reset replaces the current hash rather than retaining obsolete password hashes.
- New identities receive credential version 1. Existing databases are migrated by copying the existing hash into version 1 and removing the legacy hash columns from the identity table.
- Reset replaces the current credential, appends a metadata-only credential event for the next version and appends revocation events for every active session in the same transaction. Credential event history contains no password hashes or salts.
- Authentication uses the current credential record. Previous password hashes are not retained; only non-secret version, actor, reason and timestamp metadata remains in the append-only credential event history.
- Reactivation and credential reset are separate controls. Resetting a suspended identity does not reactivate it.
- The founder supplies the new password out of band. SIDON does not currently provide invitation or secure password-delivery workflows.

Credential reset is currently a founder-assisted recovery control, not self-service password change. MFA, founder credential recovery, OS keychain integration, device/session inventory and fine-grained reviewer/approver grants remain separate work.


## Trusted exact-payload procedure publication

- Only the authenticated procedure author may submit a publication request, and only after the procedure reaches the independently reviewed `approved` lifecycle state.
- The runtime computes the content digest from the immutable stored procedure definition and creates a request digest bound to organization, venture, procedure/version, content digest, requester, reason and timestamps.
- Requests expire after 24 hours. An expired or rejected request cannot be approved; the author must submit a new request.
- The approval queue exposes the complete SOP definition and both SHA-256 digests before the human decision.
- The author/requester and independent reviewer cannot approve. A different authenticated human or founder must decide.
- Approval, the lifecycle transition to `published`, and the append-only publication events are committed atomically. The decision event binds the exact request digest and approver identity.
- The ordinary lifecycle command rejects direct publication. A renderer-supplied boolean or actor claim cannot satisfy the runtime guard.
- Current authorization is venture-membership scoped. Fine-grained reviewer/approver grants remain future work and must be integrated before external side effects or autonomous execution.


## Live connection session revalidation

The native runtime retains the session token only in its own process memory after a successful handshake. Before dispatching each authenticated request, it resolves that token again and verifies that the session ID and identity still match the principal established at handshake. If the session has expired, been revoked, or its identity has been suspended, the runtime returns `SESSION_INVALID` and closes the connection. This closes the gap where a long-lived native-host socket could otherwise outlive account suspension or credential-reset revocation.

This check occurs before each request is dispatched. It does not interrupt a request that was already executing at the moment of revocation. Active request cancellation and immediate socket termination across all open connections remain separate runtime lifecycle work.


## Account security controls

The authenticated runtime exposes three account-scoped operations:

- `auth.sessions.list` returns up to 100 sessions for the authenticated identity, with session ID, issue/expiry timestamps, derived status and current-session marker. It never returns token digests.
- `auth.sessions.revoke` accepts only a session ID. The store verifies ownership against the authenticated identity, writes an append-only revocation event and returns the same not-found result for unknown and other-account session IDs.
- `auth.password.change` verifies the current password, rotates the scrypt credential version, appends metadata-only credential history and revokes every other active session in one transaction. The current session remains active so the user can receive confirmation.

The desktop Access & identity page includes a general account-security section for all authenticated users, including session inventory, revocation of other active sessions and self-service password change. Founder-only identity provisioning and suspension controls remain a separate section.

Session inventory is capped at the most recent 100 records. Sessions are not presented as named devices because the runtime does not yet have a trustworthy device identity lifecycle.
