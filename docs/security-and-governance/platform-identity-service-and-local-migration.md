# Platform identity service and local-account migration

## Status and decision boundary

**Status: proposed architecture; not an implementation claim.**

This document defines the boundary required to evolve SIDON from a local-first desktop identity store into an account system that can safely serve multiple devices and future hosted clients. It builds on the local session and credential controls in the account-session-management increment.

No public registration endpoint, global identity database, email provider, remote session authority, device-trust service or account-linking flow is implemented by this document. Those capabilities require a separately deployed and operated platform service.

The deployment technology is intentionally undecided. Cloudflare Workers with D1 is a plausible candidate given the broader platform direction, but it is not selected here. The identity service must remain portable behind the contracts below until deployment, key custody, availability, data residency, backup and incident-response requirements are approved.

A companion design review defines race-condition, replay, idempotency, refresh-rotation, device-proof and migration invariants: [Platform identity protocol invariants and race-condition review](platform-identity-protocol-invariants.md). Treat those invariants as part of the acceptance contract before implementing public identity endpoints.

## 1. Goals

The platform identity system must:

- Give one person a stable platform account across desktop installations and future clients.
- Authenticate a person without requiring an active workspace or venture.
- Keep account authentication separate from workspace membership, roles and resource permissions.
- Support verified email, registration, recovery, MFA and account-wide session/device revocation.
- Allow a desktop runtime to work offline without pretending that an offline device has current global revocation or policy information.
- Link existing local identities without silently transferring ownership or allowing email-only account takeover.
- Keep provider credentials, signing keys and recovery authority out of renderer processes and user devices.
- Preserve local-first use when the platform is unreachable, subject to explicit offline capability and freshness limits.

## 2. Non-goals

This service is not the workspace authorization service, agent execution broker, payment authority, customer identity provider, organisation directory or general-purpose application API. It must not grant workspace access merely because a person authenticated successfully.

It does not make local data automatically cloud-synchronised. Workspace data replication, conflict resolution and hosted execution require separate contracts.

## 3. Authority model

Use distinct authorities with explicit ownership:

| Concern | Authority |
|---|---|
| Platform person/account ID, primary email and verified-email state | Platform identity service |
| Platform password verifier, MFA factors and recovery challenges | Platform identity service |
| Platform sessions, refresh rotation and global revocation | Platform identity service |
| Local runtime's cached identity assertion and local session | Native local runtime, bounded by platform-issued assertion |
| Local workspace data and local workspace membership | Local workspace store until a separately approved sync/hosted authority exists |
| Workspace roles, resource permissions and action approvals | Workspace authorization service/runtime |
| Device key and local device enrollment | Platform device registry plus native OS key storage |
| Email delivery submission and delivery telemetry | Platform notification adapter |

A platform account is a person-level authentication identity. A workspace is an independently authorized tenant. A person may have a platform account and no workspace membership; a person may have several workspace memberships; local workspace records may exist before an account is linked.

Authentication produces an account principal. Authorization must still resolve an explicit workspace and permission for each protected operation.

## 4. Core identifiers and records

Use opaque, globally unique IDs. Never reuse local SQLite IDs as platform IDs.

### Platform account

- `account_id`: immutable platform identifier.
- `primary_email`: normalized current address.
- `email_verified_at`: nullable verification timestamp.
- `email_version`: incremented whenever the pending/current address changes.
- `account_status`: pending, active, suspended or closed.
- `credential_version`: incremented on password/factor/security changes.
- `created_at`, `updated_at`.

Email is a login attribute, not a durable identity key. Account references and foreign keys use `account_id`, never email.

### Authentication credentials and factors

Store password verifiers using a reviewed password-hashing configuration and versioned parameters. Store MFA factor secrets encrypted under managed keys, with recovery codes represented only by one-way verifiers. Factor enrollment, replacement and removal are security events and may require recent re-authentication.

### Platform session

- `session_id`, `account_id`, issue/expiry timestamps.
- Refresh-token family identifier and hashed token verifier.
- Session status/revocation metadata.
- Authentication assurance and factor evidence.
- Optional device registration reference.
- Security-event sequence/version.

Refresh tokens are high entropy, stored hashed server-side, rotated on every use and protected against reuse. Reuse of a rotated token revokes the affected token family and raises a security event. Access assertions are short-lived and signed; they are not refresh tokens.

### Device registration

A device is not identified by a user-agent, hostname or renderer-supplied label. Enrollment requires a native-generated asymmetric key pair, a challenge signed by the private key and explicit account authorization. The private key remains in OS-backed secure storage where supported.

Record public key, key algorithm/version, enrollment/revocation state, created/last-seen timestamps and a user-editable display label clearly marked as user supplied. If secure key storage is unavailable, the device must be marked lower assurance and receive a more restrictive offline policy; do not claim hardware-backed trust.

### Email challenge

Store challenge ID, account, purpose, email version, one-way token digest, expiry, attempt count, consumed/revoked state and timestamps. Raw challenge tokens are returned only at creation for delivery and must never be stored in the database or logs.

Purpose is a closed set, for example: verify-email, change-email, recover-account and sign-in-link. A challenge for one purpose cannot be reused for another.

### Local identity link

A link record maps one platform account to one local identity within one runtime installation:

- `link_id`, `account_id`, `installation_id`, `local_identity_id`.
- Linking method and assurance level.
- Created/revoked timestamps and actor.
- Conflict-resolution reference where applicable.

The installation ID is not a person identity. A local identity ID is never assumed globally unique. Enforce uniqueness for the local identity within its installation and prevent one local identity from being linked to two platform accounts at once.

## 5. Service boundaries and API contracts

Expose versioned HTTPS APIs through a platform service. These are conceptual contracts, not existing routes.

### Public unauthenticated endpoints

- `POST /v1/registration`: create a pending account and issue a verification challenge. Response must not expose whether an address already belongs to an account.
- `POST /v1/email-challenges/verify`: consume a purpose-bound, unexpired challenge once.
- `POST /v1/sessions`: authenticate with credentials and required factors; issue a short-lived access assertion and rotating refresh token.
- `POST /v1/sessions/refresh`: rotate refresh token and issue a new assertion.
- `POST /v1/recovery-requests`: start non-enumerating recovery.
- `POST /v1/recovery-completions`: consume a valid recovery challenge, rotate credentials and revoke prior sessions.
- `POST /v1/sign-in-challenges` and completion: optional passwordless flow only after equivalent anti-abuse and assurance review.

### Authenticated account endpoints

- `GET /v1/account`: return minimal account profile and verified-email state.
- `POST /v1/account/email-change`: create a pending email change and challenge; old verified email remains authoritative until verification succeeds.
- `GET /v1/sessions`: list only the caller's platform sessions.
- `DELETE /v1/sessions/{session_id}`: revoke an owned session; unknown and other-account IDs return the same non-enumerating response.
- `POST /v1/devices/enroll-challenges` and `POST /v1/devices`: challenge-based native device enrollment.
- `GET /v1/devices`, `DELETE /v1/devices/{device_id}`: list/revoke only the caller's devices.
- `POST /v1/local-links`: create a local identity link after proof of control of both identities.
- `DELETE /v1/local-links/{link_id}`: revoke a link without deleting either account or workspace.

Every mutating request needs request IDs, idempotency semantics where retries are possible, rate limits and structured audit events. Never accept account IDs, actor IDs, verified flags, role claims or permission claims from a renderer as authority.

## 6. Signed assertion contract

The identity service issues a short-lived signed assertion for a specific account and client/device context. The assertion should contain only:

- issuer and intended audience;
- subject = platform `account_id`;
- issued-at, not-before and expiry;
- unique assertion ID;
- credential/security version;
- authentication assurance and factor summary;
- device registration ID when enrolled;
- key ID for signature verification.

Do not put workspace roles, workspace membership, venture IDs, permissions, budget authority or action approvals in the assertion. Those values change independently and must be resolved by the authorization authority.

Use asymmetric signing with key IDs and a published verification-key set. Rotate keys with an overlap period, retain old public keys for verification only as long as their assertions can remain valid, and define emergency key revocation. Private signing keys remain in a managed server-side key custody system. Desktop clients must never receive signing keys.

The local runtime validates signature, issuer, audience, time bounds and supported assertion version. It also binds the assertion to the enrolled device key when the selected assurance level requires it. Unknown algorithms, issuers, audiences, key IDs or claim versions fail closed.

## 7. Offline authentication and authorization

Offline support is a first-class product requirement, but offline operation cannot provide immediate knowledge of global account suspension, device revocation or remote policy changes.

Adopt an explicit two-layer model:

1. **Platform authentication lease:** a signed, short-lived assertion cached by the native runtime after successful online authentication. The lease has an explicit maximum offline age and device binding. The exact duration is a product/security decision and must be configurable by deployment policy.
2. **Local workspace authorization:** local membership and permission records govern access to locally available data while offline. They are not proof of current platform membership or remote permission state.

When the platform is unreachable:

- Permit local sign-in only while a valid offline lease and required local device proof remain available.
- Clearly show offline status and the last successful platform validation time.
- Do not renew a platform session, verify email, complete recovery, enroll a device or claim a remote revocation succeeded.
- Queue only explicitly safe, idempotent local operations for later reconciliation.
- Block high-risk external side effects, new financial commitments, permission/role changes, ownership transfers, account recovery and other actions requiring fresh global authority.
- Apply a conservative local policy when the lease expires; do not silently extend it.
- When connectivity returns, refresh/revalidate before enabling online capabilities. Reconcile queued actions using idempotency keys and current authorization; reject stale or revoked work visibly.

The offline lease duration, grace behavior and allowed local capabilities must be decided through a threat-model review and user-facing product policy before implementation. A long-lived bearer token in a local database is not an acceptable offline design.

## 8. Safe local-to-platform linking and migration

Migration must preserve local workspaces and prevent account takeover. Email matching alone is never sufficient.

### Linking flow

1. User signs in to the platform account and completes required email/MFA checks.
2. Native runtime proves control of the local identity by re-authenticating with its current local credential or an explicitly designed founder recovery ceremony.
3. The platform issues a one-time, short-lived link challenge bound to account, installation and local identity.
4. Native runtime signs the challenge with its enrolled device key where available and submits proof of local identity control.
5. The platform creates the link idempotently. A conflict returns a neutral conflict state and requires a deliberate recovery/support process; it must not auto-merge identities.
6. Local workspace ownership, membership and audit history remain unchanged. Linking authentication identities does not transfer, duplicate or elevate workspace roles.
7. The user can revoke the link. Revocation ends the association and requires fresh linking; it does not delete local data or the platform account.

### Founder and legacy identity handling

The stable local actor ID `founder:local` must remain intact for local audit continuity. Do not replace it in place with a platform account ID. Create an explicit mapping record and preserve historical event attribution.

Existing local human identities may have duplicate or unverified email addresses. Do not bulk-link them by normalized email. Require proof of each local identity or a separately approved, audited migration ceremony.

A migration must never:
- grant a platform account workspace membership because it owns a matching email;
- grant owner/admin role based on account creation or email verification;
- merge two local identities automatically;
- overwrite local credential history or audit actor IDs;
- upload local workspace data to the platform as a side effect of account linking.

### Rollback

Before enabling linking, provide a reversible migration state: mappings can be disabled, platform sessions revoked and local authentication restored under a documented recovery process. Preserve encrypted backups and a migration ledger. Do not make irreversible identity rewrites in existing audit tables.

## 9. Email delivery and recovery security

Transactional email is a platform-side adapter. Provider selection remains open. The adapter must support idempotent submission, bounded retries, dead-letter visibility, provider status correlation and redacted telemetry. Provider acceptance means only that the provider accepted a message for processing; it does not verify mailbox ownership.

Challenge generation and verification require:
- cryptographically secure random values;
- digest-only persistence;
- strict purpose/account/email-version binding;
- short expiry and single use;
- per-account, per-address, per-IP and global abuse limits;
- uniform response behavior that avoids account enumeration;
- invalidation of superseded challenges;
- redaction from logs, traces, analytics and support exports.

Recovery must revoke existing sessions and require fresh authentication. Recovery must not create workspace membership, transfer ownership or bypass MFA without a separately reviewed recovery policy. Privileged founder recovery needs stronger controls than email-only possession.

## 10. Operational and security requirements

Before production exposure, the service needs:

- managed secret and signing-key custody, key rotation and emergency revocation;
- encrypted transport and encrypted backups, tested restore procedures;
- database migrations, point-in-time recovery and retention policy;
- abuse detection, rate limits, bot controls and alerting;
- audit events for login, failed login, factor changes, email changes, recovery, session/device revocation and linking;
- privacy-safe logs with no passwords, refresh tokens, challenge tokens, signing keys or password verifiers;
- incident response for account takeover, signing-key compromise, provider compromise and data breach;
- availability objectives and documented behavior when identity service is unavailable;
- account export/deletion and retention rules reviewed against legal obligations;
- security review and threat-model exercises before public registration.

Support staff must not be able to silently impersonate users. Any exceptional support access requires explicit, time-limited, audited authorization and must be visible to the account owner.

## 11. Delivery sequence and acceptance gates

### Gate 1 — platform identity contract

- Approve the account/session/device/challenge schemas and API contracts.
- Decide deployment topology, database, key custody, availability and data residency.
- Decide the offline lease policy and supported device assurance levels.
- No public endpoints are exposed before this gate.

### Gate 2 — authentication service

- Implement account registration, verified email, sign-in, refresh rotation, session inventory and revocation.
- Add recovery with non-enumerating responses and session revocation.
- Add service-level abuse controls and operational telemetry.
- Prove cross-account access is denied at the data layer.

### Gate 3 — native device and offline client

- Implement native device-key enrollment and OS-backed key storage.
- Implement signed assertion validation in the native runtime, not renderer code.
- Implement bounded offline lease and explicit expired/offline states.
- Demonstrate revoked/expired assertions cannot regain online access.

### Gate 4 — local identity linking

- Implement dual-proof linking, conflict handling, revocation and migration ledger.
- Preserve local workspace IDs, ownership, memberships and historical audit actor IDs.
- Test duplicate emails, multiple local installations, founder bootstrap and interrupted migration recovery.

### Gate 5 — MFA and privileged recovery

- Add MFA enrollment, step-up authentication, recovery codes and lost-factor procedures.
- Require stronger recovery for privileged identities.
- Review account deletion, data export and privacy retention.

No gate is considered complete because its UI exists. Each requires data-layer authorization, failure-path coverage, migration/rollback evidence and manual verification on supported devices.

## 12. Open founder decisions

The following are intentionally not guessed:

1. Platform deployment and data-residency target.
2. Transactional email provider.
3. Maximum offline authentication lease and capabilities allowed after expiry.
4. Supported device assurance levels and minimum OS key-storage requirements.
5. Whether platform account registration is invitation-only initially or public.
6. Account deletion and data-retention policy.
7. Founder recovery authority and emergency access model.

Until these decisions are approved, continue improving the local identity boundary and account-security UX without exposing incomplete public registration or pretending local identities are globally portable.
