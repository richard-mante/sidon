# Workspace membership and invitations

## Current lifecycle

Workspace membership is an organization-level relationship with optional venture-specific membership events. The workspace role is stored separately in append-only role history. A role does not independently grant access to a venture: runtime scope checks still require an active membership path.

The desktop Members page supports:

1. Listing active workspace members and their effective roles.
2. Creating invitations for an existing active SIDON account.
3. Selecting a role and expiry (1 hour to 30 days).
4. Displaying the high-entropy invitation token once for secure out-of-band delivery.
5. Accepting an invitation while authenticated as the account matching the invited email.
6. Revoking pending invitations.
7. Updating member roles (owner permission required).
8. Removing a member and revoking all active organization- and venture-level membership grants.

## Invitation security

- Invitation tokens contain 256 bits of random entropy.
- Only a SHA-256 digest is persisted; the raw token is returned once to the authorized inviter.
- Invitations are immutable records. Acceptance and revocation are append-only events.
- Invitations are single-use and expire. The runtime checks expiry and current workspace status during acceptance.
- Acceptance requires an authenticated, active identity whose account email exactly matches the invitation email after normalization.
- The membership grant, role grant and accepted event are written in one database transaction.
- A failed account match, expiry, revoked invitation or previously accepted invitation does not grant membership.
- Inviting an administrator or manager requires the workspace role-assignment permission. Administrators may invite members and guests.
- The owner cannot be assigned through an invitation. Owner transfer remains a separate, explicit operation.
- A workspace must retain at least one active owner. The final owner cannot be removed or downgraded.
- Administrators cannot remove owners or other administrators. Only an owner may remove those roles.
- Removing a member appends revocation events for every currently active membership scope and revokes the workspace role. Subsequent scoped runtime requests are denied even if the user remains signed in.
- The active-membership check considers both organization-level and venture-only grants, so an account that already has access through a venture cannot be invited as though it were a new workspace member.
- Member removal reads the effective role and all active membership scopes inside the same write transaction that appends revocations, avoiding a gap between the membership snapshot and the revocation.

## Current limitations

- There is no outbound email delivery yet. The inviter must deliver the one-time token through a secure channel.
- Invitations can currently target only an existing active SIDON account. Account registration and verified-email onboarding are not part of this workflow.
- Email matching proves that the accepting SIDON account has the invited email value; the current identity system does not yet provide an independent email-verification process.
- The Members page currently lists workspace members and invitations, but does not yet provide member activity, custom roles, team/project-level grants or cross-workspace sharing.
- Workspace removal revokes authorization at the runtime boundary. Session revocation and device-wide sign-out are separate identity lifecycle controls.

## Authorization boundaries

All list, create, revoke, role-change and removal operations are checked by the runtime. The desktop interface is not an authorization boundary. Membership checks, role checks, owner protections and token validation are repeated server-side.

This feature does not replace action-specific policy, approval, budget, consent or execution-time checks for external side effects.
