# Account lifecycle and recovery foundation

## Status

This document records the current local-runtime identity implementation and defines the next safe account-lifecycle increments. It is an implementation plan grounded in the current identity store, runtime routes, contracts and desktop identity surface. It does not claim that the future controls are implemented.

## Verified current behavior

The current runtime provides:

- A transactional, one-time founder bootstrap. The founder retains the stable `founder:local` actor ID.
- Human identity provisioning by the local founder. Provisioning currently requires a selected venture and grants that scope only.
- Lowercase-normalized email identifiers and passwords constrained to 12–128 characters.
- Scrypt password derivation with a random 16-byte salt and 64-byte digest.
- Append-only identity status, credential metadata, login-attempt and session-event histories.
- Random 256-bit session tokens. SQLite stores only SHA-256 token digests; the native host retains the raw token in memory.
- Twelve-hour session expiry and a rolling ten-failure-per-email/15-minute sign-in throttle.
- Runtime session validation at native-host connection establishment.
- Founder-controlled suspension and human credential reset. Both revoke all active sessions for the affected identity in the same database transaction.
- Logout revokes the current session. Reactivation does not revive previously revoked sessions.

The desktop currently supports one signed-in identity at a time. Identity administration is founder-only. The founder identity is deliberately excluded from the existing human-identity reset route.

## Gaps that must remain explicit

1. **No public account registration.** The only account creation paths are one-time founder bootstrap and founder-provisioned human identities.
2. **No verified email ownership.** Normalizing an email address is not proof that the account holder controls it.
3. **No delivery provider.** SIDON cannot truthfully claim that it sent a verification link, invitation or recovery message.
4. **No self-service password change.** Human credential rotation is currently founder-assisted; founder credential recovery is not implemented.
5. **No session inventory or per-device revocation UI.** The store can revoke sessions during suspension/reset and the current session can log out, but users cannot inspect or selectively revoke their other sessions.
6. **No MFA.** Password authentication is the only implemented user authentication factor.
7. **No durable device identity.** Session rows do not yet provide a trustworthy device name, device key, or last-activity signal. A native-host connection must not invent these values.
8. **No account deletion/deactivation lifecycle.** Suspension is reversible access control, not deletion or a complete privacy-retention workflow.

## Local identity versus platform identity

The current desktop runtime is a local-first application backed by a SQLite database on the device. Its founder bootstrap, human identities, password hashes and sessions are local to that runtime installation. They are not a shared identity authority across devices or installations.

This distinction is a hard architectural gate for public registration:

- A local account is an identity in one local SIDON runtime database. It can authenticate to that local runtime and its local workspaces.
- A platform account must be a centrally managed identity that can authenticate across devices and installations, with a consistent account lifecycle and session revocation authority.
- A local email-sending adapter does not turn local identities into platform accounts. It would also place provider credentials on individual user devices and would not provide a trustworthy global registration, recovery or revocation authority.
- The local founder bootstrap must remain available for first-run local installation and must not become a public registration backdoor.
- Platform account identity and workspace membership must remain separate. Signing up creates a personal account and personal workspace according to the platform's onboarding policy; it must not create organisation membership or elevated roles.

### Required platform identity boundary

Before public registration is implemented, define a platform identity service that owns:

1. Globally unique account IDs and normalized email addresses.
2. Verified-email state and email-version history.
3. Registration and recovery challenges, challenge expiry, replay prevention and abuse throttling.
4. Platform sessions, refresh/revocation semantics and account-wide security events.
5. A signed, short-lived credential or session assertion that local runtimes can validate without becoming the global password authority.
6. A secure local-to-platform account linking and offline-session policy.
7. A migration path for existing local founder and human identities that preserves local workspace ownership and avoids duplicate account takeover.

The platform identity service must not be introduced as an unprotected HTTP endpoint in the current local runtime. Its deployment, database, key management, abuse controls, availability and operational ownership must be designed as a separately governed service.

### Email delivery boundary

Transactional email belongs to the platform identity service, not the local desktop runtime. Provider credentials must be held by the service's secret manager. The provider adapter must support delivery submission, bounded retries, idempotency, failure/dead-letter handling and redacted delivery telemetry. Provider acceptance is not email verification; only successful use of a purpose-bound, one-time verification challenge can mark an address verified.

The transactional email provider remains an explicit deployment decision. Do not add a fake local delivery adapter, hardcode a provider, or expose provider credentials through renderer or local runtime commands.

## Required implementation sequence

### A. Session inventory and revocation

Build the next increment without requiring an email provider.

- Add an authenticated account-security surface that lists only sessions belonging to the authenticated identity.
- Return minimal metadata: session ID, issued time, expiry time, current-session marker and whether the latest event is revoked. Do not expose token digests.
- Add revocation of a selected session, scoped in the store to the authenticated identity. A user must never be able to revoke another identity's session by supplying an ID.
- Make the server re-check the session's current event state for every new native-host handshake. Existing connected clients must not be treated as permanently trusted after their session is revoked; define and implement how active sockets are closed or re-authorized.
- Keep revocation append-only and idempotent.
- Do not label a session as a device until a device identity and its trust lifecycle exist.

Acceptance:
- An account can list only its own sessions.
- Another account's session ID returns a non-enumerating not-found/forbidden result.
- Revoking a session prevents a new handshake with its token.
- Revoking the current session terminates or invalidates the current authenticated connection in a defined way.
- Revoking one session does not affect another session unless an account-wide security action explicitly requests it.
- No API response contains raw tokens, token digests, password salts or password hashes.

### B. Self-service credential change

Implement only after session inventory/revocation is available.

- Require the authenticated identity's current password and a new password.
- Apply the same password policy and scrypt parameters as sign-in.
- Increment the credential version and append metadata-only history.
- Revoke every other active session atomically with the credential update. The current connection should either be explicitly retained for a short confirmation flow or revoked after a successful response; choose one behavior and test it.
- Do not allow a renderer-supplied identity ID to select the account being changed.

Acceptance:
- Wrong current password leaves credentials and sessions unchanged.
- Successful rotation invalidates old credentials and other sessions.
- The event ledger contains actor, version, reason and timestamp but no secret material.
- The UI clearly communicates which sessions were signed out.

### C. Verified email and outbound delivery

Do not build a fake verification flow. First select and configure a real delivery provider and define its operational boundary.

- Store a verification challenge digest, never the raw challenge.
- Bind the challenge to an identity/email version, expiry, one-time use and purpose.
- Rate-limit challenge creation and verification attempts.
- Make email changes pending until the new address is verified; preserve the old verified address until then.
- Keep provider credentials in an approved secret store, not SQLite, renderer state, source code or logs.
- Treat provider acceptance as delivery submission, not proof that a person received or controls the mailbox.
- Redact challenge tokens and addresses from operational logs where appropriate.

Acceptance:
- An account cannot claim an email as verified merely by submitting it.
- Expired, replayed, revoked and purpose-mismatched challenges fail.
- A challenge for an old email version cannot verify a newer pending address.
- Provider failure leaves the account in a safe pending state and can be retried without creating multiple valid challenges.

### D. Registration and recovery

Only after verified email and delivery are operational:

- Add public registration with abuse controls, verified email ownership and a safe initial workspace-creation path.
- Keep personal workspace creation separate from organisation membership and invitations.
- Add recovery challenges that do not reveal whether an email is registered.
- Recovery must revoke existing sessions and require a fresh sign-in.
- Protect founder recovery with a separately designed recovery authority; do not silently weaken the founder-only boundary or make an email-only reset sufficient for a privileged founder.

Acceptance:
- Registration cannot create an unverified active identity.
- Duplicate and unknown email responses do not enable account enumeration.
- Recovery is single-use, expiring, rate-limited and fully audited.
- Recovery cannot grant workspace membership, ownership or elevated permissions.

### E. MFA and device trust

Treat MFA and device trust as separate security projects. Do not infer device trust from a session token or OS username. Define recovery codes, authenticator enrollment, device-key lifecycle, lost-device revocation and native-host key storage before enabling them.

## Cross-cutting invariants

- The authenticated principal always comes from the runtime-resolved session, never from request payload identity fields.
- Session listing and revocation are scoped by the authenticated identity in the data layer, not merely hidden in the UI.
- Credential changes, session revocations and their audit events commit atomically.
- Workspace membership and workspace roles remain independent from account authentication.
- A valid account session does not imply access to any workspace.
- No account lifecycle operation silently grants workspace membership, owner role, approval authority or permission to perform external side effects.
- Never log raw passwords, session tokens, verification challenges, recovery challenges, salts or derived password digests.
- Keep the app usable in local/offline mode without pretending that email-dependent operations succeeded.

## Implemented in the account-security increment

The following items are implemented in the account-session-management branch, subject to the user's local manual validation.

### A. Session inventory and revocation

- Authenticated users can list up to 100 of their own sessions.
- Session responses contain only session ID, issue time, expiry time, derived status and a current-session marker. Token digests and raw tokens are never returned.
- Session listing is filtered by authenticated identity in the data store.
- A user can revoke a session only when it belongs to that same identity. Cross-account IDs return a non-enumerating `SESSION_NOT_FOUND`.
- Revocation is append-only and idempotent. Expired sessions cannot be newly revoked.
- The desktop Account Security page displays session history and allows revoking other active sessions. The current session is ended through the normal Sign out action.
- The native runtime revalidates a session before every request on an existing socket, so a revoked session cannot continue issuing later requests through an already-open connection.

### B. Self-service credential rotation

- The authenticated identity can change its own password by supplying the current password and a different new password. Failed current-password checks use the existing per-email ten-failure/15-minute throttle.
- The data layer derives the account identity from the authenticated principal; the request cannot nominate another identity.
- Credential update, credential-version event and revocation of all other active sessions commit in one SQLite transaction.
- The current session is deliberately retained so the user is not disconnected before the UI can confirm the change.
- Password salts and digests remain outside the append-only credential event ledger.
- The desktop Account Security page provides current password, new password and confirmation fields and refreshes the session inventory after success.

### Remaining account lifecycle work

1. Implement trustworthy device/session metadata only after a native device identity exists. Do not label a session as a device based on a user-agent or renderer-supplied string.
2. Select and configure a real outbound delivery provider and secret-management path.
3. Implement verified email challenges, then public registration and non-enumerating account recovery.
4. Design MFA and founder recovery as separate security projects.

These capabilities are not represented as complete by this increment. No provider delivery, email verification, public registration, recovery or MFA is claimed.
