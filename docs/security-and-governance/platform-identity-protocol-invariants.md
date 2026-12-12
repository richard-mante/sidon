# Platform identity protocol invariants and race-condition review

## Status

This is a design-level security review of the proposed platform identity architecture. It does not select a deployment provider, change the account model, or claim that any platform endpoint exists. It supplements [Platform identity service and local account migration](platform-identity-service-and-local-migration.md).

The purpose is to make the proposal implementable without leaving concurrency, replay, or retry behavior to individual endpoint implementations.

## 1. Global request rules

Every authenticated or unauthenticated mutation must:

- Validate input shape, size, encoding and allowed enum values before database work.
- Apply abuse controls before expensive password hashing, challenge verification or email submission.
- Generate a server-side request/correlation ID; never trust a client-supplied ID as an audit identity.
- Use an idempotency key for operations whose clients or intermediaries may retry after an uncertain response.
- Bind idempotency records to the operation, authenticated account (or a privacy-safe anonymous subject), and canonical request digest. Reusing a key with a different digest must return a conflict, not replay a prior result.
- Persist the state transition and its security/audit event atomically.
- Return stable, non-enumerating responses where account existence, email ownership, session ownership or challenge validity could otherwise be disclosed.
- Avoid logging credentials, bearer values, challenge values, password verifiers, raw email challenge URLs or full authorization headers.

Idempotency records need a documented retention period that exceeds the maximum supported retry window. Expiry must not permit a delayed duplicate to repeat a sensitive action.

## 2. Email challenge state machine

A challenge has one terminal outcome: consumed, expired, superseded, revoked or exhausted. It must never return to a usable state.

Suggested states:

`issued -> consumed | expired | superseded | revoked | exhausted`

Required invariants:

1. Generate tokens with a cryptographically secure random source and persist only a keyed or cryptographic digest appropriate to the threat model. Never persist or log the raw token.
2. Bind each challenge to exactly one account, purpose, email version and intended address. A challenge for an old email version becomes invalid when the address changes.
3. Enforce expiry, attempt limits, purpose, version and unused status in the same atomic database operation that consumes the challenge.
4. Two concurrent verification requests using the same token must result in at most one successful consumption. The loser receives the same invalid/used outcome as any other unusable challenge.
5. Superseding a challenge and issuing its replacement must be atomic with respect to the challenge family/purpose, so an older challenge cannot win a race after a newer one is issued.
6. Rate-limit challenge creation and verification independently by account, destination address, source network and global service capacity. Do not rely on a single IP limit.
7. A successful verification changes the account's verified state only if the challenge's email version still matches the account's current version.
8. A delivery retry must reuse the same logical challenge and outbox event; it must not create a second valid token merely because the email provider timed out.

The API must not reveal whether a challenge was unknown, expired, consumed, superseded, exhausted or bound to another account when that distinction would disclose account state.

## 3. Refresh-token rotation and session revocation

Refresh-token rotation is a single-use state transition, not a read-then-write sequence.

Required invariants:

- A refresh token belongs to one session and one token family and is accepted only while the session and account are active.
- Rotation atomically marks the presented token as used and creates exactly one successor. Concurrent refresh attempts cannot both create valid successors.
- Reuse of a previously rotated token revokes the family according to the documented reuse policy and records a security event. The response must not disclose which token-family state was found.
- Session revocation and refresh rotation serialize against each other. If revocation commits first, refresh fails; if rotation commits first, subsequent revocation invalidates the resulting session/family.
- Password, MFA-factor, recovery and account-status changes must define which sessions/families are revoked and commit that decision with the credential/security change.
- A lost refresh response must be recoverable through the same idempotency key without issuing multiple successors. The server must not return a raw successor token to a different idempotency subject or after the replay window.
- Access assertions remain short-lived and must be checked for issuer, audience, signature algorithm, key ID, time bounds, subject status/version and supported claim version.

A client must never treat a refresh timeout as proof that the old token remains valid. It should retry only under the specified idempotency/recovery contract and otherwise require reauthentication.

## 4. Device enrollment and proof of possession

Device enrollment must be a challenge-response protocol with explicit one-time state.

1. The service creates a short-lived enrollment challenge bound to the authenticated account, intended operation and supported key algorithm.
2. The native client generates the key pair locally and signs the exact canonical challenge payload.
3. The service verifies the signature, challenge state, expiry, account/session assurance and key policy before atomically consuming the challenge and registering the public key.
4. A challenge can register at most one key. Concurrent submissions or retries cannot create multiple device records.
5. Device revocation serializes against assertion issuance and refresh. A revoked device cannot obtain new device-bound assertions.
6. Device display labels are user-supplied metadata only. They are never evidence of device identity or assurance.
7. If OS-backed key storage is unavailable, record the lower assurance explicitly and apply the approved restrictive policy; do not silently fall back while preserving a hardware-backed claim.

The assertion/device-binding design must state whether each client proves possession on every sensitive request, only during refresh, or through another native-host protocol. A device ID claim alone is not proof of possession.

## 5. Local identity linking and migration concurrency

The dual-proof link flow must be protected against races and partial completion.

- Enforce a database uniqueness constraint for one active link per `(installation_id, local_identity_id)`.
- Enforce the approved cardinality for platform accounts and installations with explicit unique constraints; do not rely on pre-insert application checks.
- Bind the link challenge to the exact platform account, installation, local identity, local proof method, device assurance and expiry.
- Consume the challenge and create the mapping in one transaction. A repeated identical request returns the same mapping result; a different account or local identity conflicts.
- Recheck that the local identity is active and still controlled by the authenticated local session at commit time.
- Never update workspace ownership, membership, roles, resource IDs or historical actor IDs as part of linking.
- An interrupted migration must be resumable from a durable migration ledger with explicit states; it must not infer success from the presence of an email match or a partially written mapping.
- Link revocation must not erase the mapping's audit history or delete either identity. Re-linking requires a fresh proof ceremony.

A platform account may be linked to multiple local installations only if that is an explicitly approved cardinality. The proposal should decide and enforce this before implementation rather than infer it from the schema.

## 6. Transactional email outbox

Email submission must not occur inside the database transaction that creates or consumes a challenge.

Use a durable outbox:

1. In one transaction, persist the challenge and a redacted delivery-intent record with a stable event ID.
2. A worker claims the outbox item with a lease/claim token and bounded expiry.
3. The adapter submits using the stable provider idempotency key where supported.
4. Persist provider acceptance/failure metadata without treating acceptance as verification.
5. Retry transient failures with bounded exponential backoff and jitter; terminal failures move to a reviewable dead-letter state.
6. Reclaim abandoned leases after worker failure without creating a second logical challenge.
7. Redact destination addresses and provider payloads according to the approved privacy policy.

If the provider does not support idempotent submission, duplicate delivery may occur. The challenge remains single-use, and the message must be safe to receive more than once.

## 7. Clock, key and version handling

- Use server/database time as the authority for expiry and ordering; client timestamps are informational only.
- Define a small, explicit clock-skew allowance for signed assertions and reject assertions outside it. Do not let clock tolerance extend the maximum offline lease.
- Require explicit key IDs and supported algorithms. Reject algorithm substitution, unknown key IDs and unsupported assertion versions.
- Publish and cache verification keys with a defined refresh path. Emergency key revocation must override stale cached key material when online.
- Credential/security version changes must invalidate assertions or sessions according to a documented version-check policy.
- Version all persistent records and API contracts so old clients fail safely rather than interpreting new states permissively.

## 8. Required failure and concurrency scenarios

These scenarios should be included in the implementation acceptance plan before public exposure:

| Area | Scenario | Required result |
|---|---|---|
| Email challenge | Same token verified concurrently | At most one success |
| Email challenge | Old email challenge races with email change | Old version cannot verify |
| Email challenge | Delivery worker retries after timeout | Same logical challenge; no extra valid token |
| Refresh | Same refresh token used concurrently | One successor at most |
| Refresh | Rotated token reused | Family policy applied; security event recorded |
| Refresh | Revocation races with refresh | Serialized; revoked session cannot remain usable |
| Device | Enrollment challenge replayed | No second enrollment |
| Device | Revocation races with assertion issuance | No new usable assertion after revocation commits |
| Linking | Same local identity linked concurrently to two accounts | One mapping at most |
| Linking | Process stops during migration | Durable state allows safe resume or rollback |
| Idempotency | Same key with different request digest | Conflict; no second side effect |
| Outbox | Worker crashes after provider acceptance | Retry does not create a second logical challenge |

These are design acceptance requirements, not claims that tests have been written or executed.

## 9. Decisions still requiring approval

This review intentionally does not decide:

- Platform deployment, database, data residency or key-management provider.
- Email provider and whether it supports idempotent sends.
- Offline lease maximum, clock-skew allowance and post-expiry local capabilities.
- Device assurance tiers and the minimum supported OS secure-storage guarantees.
- Whether one platform account may link to multiple installations and the maximum number.
- Idempotency retention, challenge expiry/attempt limits and refresh-token replay response window.
- Registration policy, account deletion/retention and founder recovery authority.

Resolve these decisions in a versioned decision record before implementing the corresponding service behavior.
