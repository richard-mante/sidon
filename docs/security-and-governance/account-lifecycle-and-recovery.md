# Account lifecycle and recovery foundation

## Status

This document distinguishes the implemented **local-runtime account-security controls** from the proposed **platform identity service**. Local identity and session records live in the SQLite database of one SIDON runtime installation. They are not yet a global account authority shared across installations.

The implementation status below is source-based and remains subject to the founder's manual validation on the target device. Authored regression tests are not represented as executed tests.

## Implemented local-runtime behavior

- One-time transactional founder bootstrap with the stable actor ID `founder:local`.
- Local human identity provisioning and account suspension/activation controls.
- Passwords use scrypt with a random 16-byte salt and a 64-byte digest; password material is not stored in plaintext.
- Failed sign-in attempts are recorded and throttled at ten failures per normalized email in a rolling 15-minute window.
- Successful authentication issues a random 256-bit session token with a 12-hour lifetime. SQLite stores only its SHA-256 digest; the raw token remains in native-host process memory.
- Session inventory returns up to 100 sessions belonging to the authenticated identity, with ID, issue/expiry times, derived status and current-session marker. Token material is not returned.
- Session revocation is identity-scoped in the data layer, append-only and idempotent. Unknown and other-account session IDs produce the same non-enumerating not-found result.
- The native runtime revalidates the session before dispatching each request on an established connection. Expired, revoked or suspended sessions are rejected and the connection is closed. A request already executing when revocation occurs is not pre-empted.
- Authenticated users can change their own password after verifying the current password. Credential-version metadata and revocation of other active sessions commit in the same transaction. The current session is retained so the UI can confirm success.
- Founder-assisted credential reset and account suspension revoke affected active sessions transactionally. Reactivation does not restore revoked sessions.
- The desktop exposes an Account Security surface for session inventory/revocation and self-service password change. It does not invent device names.

## Local account limitations that remain

1. **No platform-wide account authority.** Identity, credentials and sessions are local to one runtime installation.
2. **No verified email ownership.** Email normalization is not proof of mailbox control.
3. **No outbound transactional email.** SIDON must not claim to send verification, invitation or recovery messages.
4. **No public registration or self-service recovery.** Account creation remains local bootstrap/founder provisioning; founder recovery needs a stronger separately designed authority.
5. **No MFA.** Password authentication is the current local factor.
6. **No trusted device identity.** Session IDs are not devices. There is no native device-key enrollment lifecycle or trustworthy device label.
7. **No account deletion and retention workflow.** Suspension is reversible access control, not deletion or a complete privacy lifecycle.
8. **No OS-backed session/credential key storage guarantee.** The local session token is held in native process memory, but a fully compromised OS user or native host remains inside the compromise boundary.
9. **Single active desktop identity.** Account switching requires sign-out and sign-in.

## Security invariants

- The authenticated principal is derived from the runtime-resolved session, never from renderer-supplied identity, actor, reviewer, approver or timestamp fields.
- Session inventory and revocation are scoped to the authenticated identity in the store.
- Credential changes, credential events and related session revocations are atomic.
- Workspace membership, workspace roles and resource permissions are independent from account authentication.
- A valid local account session does not imply access to any workspace.
- Account lifecycle operations do not grant workspace membership, ownership, approval authority or permission for external side effects.
- Raw passwords, session tokens, token digests, password salts/digests and future challenge secrets must not appear in API responses, logs or audit-event payloads.
- Offline local use must not be presented as successful remote verification, delivery, recovery or revocation.

## Platform identity boundary

The next account lifecycle milestone is not to bolt email delivery onto the local desktop runtime. It is to introduce a separately deployed platform identity service with explicit operational ownership.

The proposed architecture is documented in [Platform identity service and local account migration](platform-identity-service-and-local-migration.md). It defines:

- Globally unique platform account IDs, normalized email and verified-email versioning.
- Password credentials, MFA factors, recovery challenges and platform-wide sessions.
- Rotating refresh tokens, short-lived signed authentication assertions and server-side signing-key custody.
- Native device enrollment based on a device-generated asymmetric key, not user-agent or renderer claims.
- A bounded offline authentication lease, clearly distinct from current remote authorization.
- Dual-proof linking of a platform account to an existing local identity.
- A migration ledger that preserves `founder:local`, local workspace ownership, memberships and historical audit attribution.

That document is a **proposal**, not a deployed service or accepted vendor architecture. Cloudflare Workers + D1 is only a candidate; no deployment platform, database, email provider, key-management provider or data-residency target has been selected.

### Email delivery boundary

Transactional email belongs to the platform service. Provider credentials must remain server-side in an approved secret manager. Delivery needs idempotent submission, bounded retries, failure handling and redacted telemetry. Provider acceptance is not verification; only successful consumption of a purpose-bound, expiring, one-time challenge can establish email ownership.

Do not add a local fake sender, expose provider credentials to the renderer/native desktop, or mark an address verified because a provider accepted a message.

## Delivery sequence

### 1. Platform identity contract and deployment decision

Approve account/session/device/challenge contracts, deployment topology, database, key custody, availability, data residency, operational ownership and offline lease policy. Do not expose public registration before these decisions.

### 2. Platform authentication service

Implement registration, verified email, sign-in, refresh rotation, session inventory/revocation and non-enumerating recovery. Add abuse controls, audit, incident response and backup/restore before production exposure.

### 3. Native device and offline authentication

Implement native key generation/storage, device enrollment, assertion verification inside the native runtime and a bounded offline lease. Expired leases must not silently extend or enable high-risk external actions.

### 4. Local identity linking and migration

Require proof of control of both the platform account and local identity. Resolve conflicts deliberately; never link by matching email alone. Preserve local workspace and audit ownership. Provide rollback and a migration ledger.

### 5. MFA, privileged recovery and privacy lifecycle

Add MFA, recovery codes, step-up authentication, stronger founder recovery, account export/deletion and retention controls under separate security review.

## Acceptance rules

- A platform account can exist without workspace membership.
- Authentication never grants a workspace role or resource permission.
- Unknown/other-account session and recovery identifiers do not reveal account existence.
- Refresh-token reuse, expired/replayed challenges and revoked sessions fail closed.
- Offline mode clearly communicates stale authority and blocks operations that require fresh global authorization.
- Linking never changes local workspace ownership or historical actor IDs.
- No account lifecycle milestone is complete merely because a UI exists; data-layer authorization, failure paths, migration/rollback and manual device verification are required.

## Open decisions

- Platform deployment and data-residency target.
- Transactional email provider and secret-management system.
- Maximum offline authentication lease and capabilities after expiry.
- Supported device assurance levels and OS key-storage requirements.
- Invitation-only versus public registration at launch.
- Account deletion and retention policy.
- Founder recovery and emergency-access authority.

Until these decisions are approved, continue improving the local account boundary without exposing incomplete registration, email verification, recovery or device-trust claims.
