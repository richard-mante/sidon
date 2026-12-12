# Local identity and authenticated sessions

## Purpose and authority boundary

SIDON uses authenticated human identities to attribute consequential actions and enforce separation of duties. These identities are local to one runtime installation today; they are not yet globally portable platform accounts.

Authentication identifies the person acting. It does not, by itself, grant access to a workspace, venture, resource or consequential action. Workspace membership, roles and resource permissions are resolved separately by the workspace authorization layer.

The platform identity proposal and local-account migration boundary are documented in [Platform identity service and local account migration](platform-identity-service-and-local-migration.md).

## First-run bootstrap and credentials

- The first native-host-authenticated request may create exactly one founder account.
- The founder retains the stable actor ID `founder:local`, preserving existing workspace and audit ownership.
- Bootstrap is one-time and transactional; subsequent bootstrap attempts are rejected.
- Email is normalized to lowercase and used as the local login identifier. This is not email verification.
- Passwords are constrained to 12–128 characters and hashed with Node scrypt using a fresh random 16-byte salt and a 64-byte derived digest.
- Failed sign-in attempts are recorded append-only and limited to ten failures per normalized email in a rolling 15-minute window.

## Session lifecycle

- Successful login issues a random 256-bit session token with a 12-hour lifetime.
- SQLite stores only the SHA-256 digest. The raw token remains in native-host process memory and is not returned to the renderer or persisted to disk.
- Each native-host IPC connection presents the per-launch host capability and session token. The runtime resolves the token at handshake and revalidates the same session ID and identity before dispatching every subsequent request.
- An expired, revoked or suspended session receives `SESSION_INVALID`; the socket is closed. A request already executing at the moment of revocation is not pre-empted.
- Logout and graceful native-host shutdown append revocation events. After abrupt process termination, a session record can remain until expiry, but the raw token is lost with process memory.
- Session records/events, identity-status history, login-attempt history and credential event metadata are append-only.

## Account security controls

The authenticated runtime exposes:

- `auth.sessions.list`: lists up to 100 sessions for the authenticated identity, including session ID, issue/expiry times, derived status and current-session marker. Token digests are never returned.
- `auth.sessions.revoke`: revokes a selected session only after the store verifies that it belongs to the authenticated identity. Unknown and other-account IDs return the same non-enumerating not-found result. Revocation is append-only and idempotent.
- `auth.password.change`: verifies the current password, rotates the credential version, appends metadata-only credential history and revokes other active sessions in one transaction. The current session remains active so the UI can confirm success.

Founder-assisted credential reset and identity suspension remain separate administrative controls. Reset/suspension revokes the affected identity's active sessions transactionally. Reactivation does not revive old sessions; a fresh sign-in is required.

The desktop Account Security surface lists session records and allows revocation of other active sessions. The current session ends through Sign out. The UI deliberately does not call sessions devices or invent device names.

## Runtime principal and workspace authorization

- Actor identity and actor type come from the resolved native-host session, not renderer payload fields.
- A valid authenticated identity does not imply workspace access.
- Workspace creation, membership, role assignment, venture administration and resource access are governed by workspace-scoped authorization and the effective role/permission model. Consult the workspace membership and authorization documents for the current permission matrix.
- Requests must carry explicit scope where required; the runtime must not infer a user's authority from a stale default venture.
- Identity authentication must not grant agent execution, tool access, budget authority, approvals or external side-effect permissions.

## Separation of duties for procedure publication

For a procedure version:

1. The author cannot review or approve their own version.
2. The reviewer cannot approve the same version.
3. A separate authenticated human may approve a reviewed version.
4. Publication requires an author-created, expiring request bound to the immutable procedure content digest and a separate authenticated human decision. The author, requester and reviewer cannot approve.
5. The runtime records the approval against the exact request digest and publishes atomically. Renderer-supplied `humanApproval`, actor IDs or timestamps cannot satisfy the runtime guard.

The approval queue exposes the complete procedure definition and its content/request digests before the human decision. Requests expire after 24 hours; expired or rejected requests require a new request. The ordinary lifecycle command cannot bypass the trusted publication path.

## Current limitations

- Only one account is active in a desktop runtime at a time; switching accounts requires sign-out and sign-in.
- Local identities and sessions are scoped to one SQLite runtime installation.
- No public registration, verified-email flow, outbound transactional email, self-service account recovery, MFA or trusted device identity is implemented.
- Founder credential recovery is not implemented.
- OS-backed storage for durable device keys and a platform session authority remain future work.
- A fully compromised local OS account or native host remains inside the local compromise boundary.
- Fine-grained authorization for external side effects and autonomous agent execution remains a separate control-plane requirement. These account controls do not enable such execution.

## Trusted exact-payload procedure publication

- Only the authenticated procedure author may submit a publication request, and only after the procedure reaches the independently reviewed `approved` lifecycle state.
- The runtime computes the content digest from the immutable stored procedure definition and creates a request digest bound to organization, venture, procedure/version, content digest, requester, reason and timestamps.
- Requests expire after 24 hours. An expired or rejected request cannot be approved; the author must submit a new request.
- The approval queue exposes the complete SOP definition and both SHA-256 digests before the human decision.
- The author/requester and independent reviewer cannot approve. A different authenticated human or founder must decide.
- Approval, the lifecycle transition to `published`, and append-only publication events are committed atomically. The decision event binds the exact request digest and approver identity.
- The ordinary lifecycle command rejects direct publication. A renderer-supplied boolean or actor claim cannot satisfy the runtime guard.
- Current authorization is venture-membership scoped. Fine-grained reviewer/approver grants remain future work and must be integrated before external side effects or autonomous execution.

## Security limitations and operational notes

The local runtime currently protects session tokens from renderer access, but this does not protect against a fully compromised OS user or native host. Abrupt process termination loses the in-memory raw token but may leave its database record until expiry. The local identity store is not a global revocation authority.

The platform identity proposal defines the future signed-assertion and bounded offline-lease model. Do not treat a local session as a platform session, a session record as a device, or successful authentication as current authorization for remote operations.
