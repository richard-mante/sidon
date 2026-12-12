import { createHash, randomBytes, randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import type { WorkspaceInvitationCreate, WorkspaceInvitationRecord } from "@sidon/contracts";
import { recordWorkspaceRole } from "./workspace-authorization.js";

type Row = Record<string, unknown>;
type InvitationStatus = "pending" | "accepted" | "revoked" | "expired";

export class WorkspaceInvitationError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "WorkspaceInvitationError";
  }
}

function digestToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

function latestStatus(db: Database.Database, invitationId: string): InvitationStatus {
  const row = db.prepare(
    "SELECT event_type FROM workspace_invitation_events WHERE invitation_id=? ORDER BY sequence DESC LIMIT 1"
  ).get(invitationId) as Row | undefined;
  return row ? String(row.event_type) as InvitationStatus : "pending";
}

function toInvitation(row: Row, status: InvitationStatus): WorkspaceInvitationRecord {
  return {
    id: String(row.id),
    email: String(row.email),
    organizationId: String(row.organization_id),
    role: String(row.role) as WorkspaceInvitationRecord["role"],
    invitedBy: String(row.invited_by),
    expiresAt: String(row.expires_at),
    createdAt: String(row.created_at),
    status
  };
}

export function initializeWorkspaceInvitations(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS workspace_invitations (
      id TEXT PRIMARY KEY,
      token_digest TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL,
      organization_id TEXT NOT NULL REFERENCES organizations(id),
      role TEXT NOT NULL CHECK(role IN ('administrator','manager','member','guest')),
      invited_by TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS workspace_invitations_org_idx
      ON workspace_invitations(organization_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS workspace_invitations_email_idx
      ON workspace_invitations(email, expires_at);
    CREATE TABLE IF NOT EXISTS workspace_invitation_events (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      invitation_id TEXT NOT NULL REFERENCES workspace_invitations(id),
      event_type TEXT NOT NULL CHECK(event_type IN ('accepted','revoked','expired')),
      actor_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      occurred_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS workspace_invitation_events_latest_idx
      ON workspace_invitation_events(invitation_id, sequence DESC);
    CREATE TRIGGER IF NOT EXISTS workspace_invitations_no_update
      BEFORE UPDATE ON workspace_invitations BEGIN
      SELECT RAISE(ABORT, 'workspace invitations are immutable');
    END;
    CREATE TRIGGER IF NOT EXISTS workspace_invitations_no_delete
      BEFORE DELETE ON workspace_invitations BEGIN
      SELECT RAISE(ABORT, 'workspace invitations are immutable');
    END;
    CREATE TRIGGER IF NOT EXISTS workspace_invitation_events_no_update
      BEFORE UPDATE ON workspace_invitation_events BEGIN
      SELECT RAISE(ABORT, 'workspace invitation history is append-only');
    END;
    CREATE TRIGGER IF NOT EXISTS workspace_invitation_events_no_delete
      BEFORE DELETE ON workspace_invitation_events BEGIN
      SELECT RAISE(ABORT, 'workspace invitation history is append-only');
    END;
  `);
}

export function createWorkspaceInvitation(
  db: Database.Database,
  input: WorkspaceInvitationCreate,
  invitedBy: string,
  now = new Date()
): { invitation: WorkspaceInvitationRecord; invitationToken: string } {
  const email = input.email.toLowerCase();
  const identity = db.prepare(`
    SELECT identity.id, identity.email,
      (SELECT status FROM identity_status_events WHERE identity_id=identity.id ORDER BY sequence DESC LIMIT 1) AS status
    FROM human_identities AS identity WHERE identity.email=?
  `).get(email) as Row | undefined;
  if (!identity || identity.status !== "active") {
    throw new WorkspaceInvitationError("INVITATION_ACCOUNT_NOT_FOUND", "An active SIDON account with this email address is required before it can be invited.");
  }
  const organization = db.prepare("SELECT status FROM organizations WHERE id=?").get(input.scope.organizationId) as Row | undefined;
  if (!organization || organization.status !== "active") {
    throw new WorkspaceInvitationError("WORKSPACE_UNAVAILABLE", "The workspace is not available.");
  }
  if (String(identity.id) === invitedBy) {
    throw new WorkspaceInvitationError("INVITATION_SELF_FORBIDDEN", "You cannot invite your own account.");
  }
  // A venture-only membership is still a workspace relationship. Checking only
  // the organization-level row allowed invitations to be issued to accounts that
  // already had access through a specific venture.
  const activeMembership = db.prepare(`
    SELECT 1 FROM scope_membership_events AS event
    WHERE event.actor_id=? AND event.organization_id=?
      AND event.sequence=(
        SELECT MAX(latest.sequence) FROM scope_membership_events AS latest
        WHERE latest.actor_id=event.actor_id
          AND latest.organization_id=event.organization_id
          AND latest.venture_id IS event.venture_id
      )
      AND event.event_type='granted'
    LIMIT 1
  `).get(String(identity.id), input.scope.organizationId);
  if (activeMembership) {
    throw new WorkspaceInvitationError("INVITATION_ALREADY_MEMBER", "This account is already a member of the workspace.");
  }
  const duplicate = db.prepare(`
    SELECT invitation.id FROM workspace_invitations AS invitation
    WHERE invitation.email=? AND invitation.organization_id=?
      AND invitation.expires_at>? AND NOT EXISTS (
        SELECT 1 FROM workspace_invitation_events AS event
        WHERE event.invitation_id=invitation.id
        ORDER BY event.sequence DESC LIMIT 1
      )
  `).get(email, input.scope.organizationId, now.toISOString());
  if (duplicate) {
    throw new WorkspaceInvitationError("INVITATION_ALREADY_PENDING", "A pending invitation already exists for this email address.");
  }

  const token = randomBytes(32).toString("base64url");
  const id = randomUUID();
  const expiresAt = new Date(now.getTime() + input.expiresInHours * 60 * 60 * 1000).toISOString();
  db.prepare(`
    INSERT INTO workspace_invitations(id,token_digest,email,organization_id,role,invited_by,expires_at,created_at)
    VALUES(?,?,?,?,?,?,?,?)
  `).run(id, digestToken(token), email, input.scope.organizationId, input.role, invitedBy, expiresAt, now.toISOString());
  const row = db.prepare("SELECT * FROM workspace_invitations WHERE id=?").get(id) as Row;
  return { invitation: toInvitation(row, "pending"), invitationToken: token };
}

export function listWorkspaceInvitations(
  db: Database.Database,
  organizationId: string,
  now = new Date()
): WorkspaceInvitationRecord[] {
  const rows = db.prepare(
    "SELECT * FROM workspace_invitations WHERE organization_id=? ORDER BY created_at DESC,id"
  ).all(organizationId) as Row[];
  return rows.map(row => {
    const status = latestStatus(db, String(row.id));
    return toInvitation(row, status === "pending" && Date.parse(String(row.expires_at)) <= now.getTime() ? "expired" : status);
  });
}

export function revokeWorkspaceInvitation(
  db: Database.Database,
  invitationId: string,
  organizationId: string,
  actorId: string,
  reason: string,
  now = new Date()
): void {
  const row = db.prepare("SELECT id FROM workspace_invitations WHERE id=? AND organization_id=?")
    .get(invitationId, organizationId);
  if (!row) throw new WorkspaceInvitationError("INVITATION_NOT_FOUND", "The workspace invitation does not exist.");
  if (latestStatus(db, invitationId) !== "pending") {
    throw new WorkspaceInvitationError("INVITATION_NOT_PENDING", "Only a pending invitation can be revoked.");
  }
  const occurredAt = now.toISOString();
  const expiresAt = db.prepare("SELECT expires_at FROM workspace_invitations WHERE id=?").get(invitationId) as Row;
  if (Date.parse(String(expiresAt.expires_at)) <= now.getTime()) {
    throw new WorkspaceInvitationError("INVITATION_EXPIRED", "This invitation has expired.");
  }
  db.prepare("INSERT INTO workspace_invitation_events(id,invitation_id,event_type,actor_id,reason,occurred_at) VALUES(?,?,'revoked',?,?,?)")
    .run(randomUUID(), invitationId, actorId, reason, occurredAt);
}

export function acceptWorkspaceInvitation(
  db: Database.Database,
  token: string,
  actorId: string,
  now = new Date()
): WorkspaceInvitationRecord {
  if (!token || token.length > 256) {
    throw new WorkspaceInvitationError("INVITATION_INVALID", "The invitation token is invalid.");
  }

  const digest = digestToken(token);
  const transaction = db.transaction(() => {
    // Resolve the invitation first, then bind it to the exact authenticated
    // identity inside the same transaction as the membership grant.
    const row = db.prepare(
      "SELECT * FROM workspace_invitations WHERE token_digest=?"
    ).get(digest) as Row | undefined;
    if (!row) {
      throw new WorkspaceInvitationError("INVITATION_INVALID", "The invitation token is invalid.");
    }

    const identity = db.prepare(`
      SELECT identity.email,
        (SELECT status FROM identity_status_events
          WHERE identity_id=identity.id ORDER BY sequence DESC LIMIT 1) AS status
      FROM human_identities AS identity
      WHERE identity.id=?
    `).get(actorId) as Row | undefined;
    if (!identity || String(identity.email).toLowerCase() !== String(row.email).toLowerCase() ||
        identity.status !== "active") {
      throw new WorkspaceInvitationError("INVITATION_ACCOUNT_MISMATCH", "Sign in with the active account this invitation was sent to.");
    }

    const current = db.prepare(
      "SELECT event_type FROM workspace_invitation_events WHERE invitation_id=? ORDER BY sequence DESC LIMIT 1"
    ).get(String(row.id)) as Row | undefined;
    if (current) {
      throw new WorkspaceInvitationError("INVITATION_NOT_PENDING", "This invitation has already been used or revoked.");
    }
    if (Date.parse(String(row.expires_at)) <= now.getTime()) {
      throw new WorkspaceInvitationError("INVITATION_EXPIRED", "This invitation has expired.");
    }

    const organization = db.prepare("SELECT status FROM organizations WHERE id=?")
      .get(String(row.organization_id)) as Row | undefined;
    if (!organization || organization.status !== "active") {
      throw new WorkspaceInvitationError("WORKSPACE_UNAVAILABLE", "The workspace is no longer available.");
    }

    // Membership may have been granted by another path after the invitation
    // was issued. Do not silently overwrite that membership's role.
    const activeMembership = db.prepare(`
      SELECT 1 FROM scope_membership_events AS event
      WHERE event.actor_id=? AND event.organization_id=?
        AND event.sequence=(
          SELECT MAX(latest.sequence) FROM scope_membership_events AS latest
          WHERE latest.actor_id=event.actor_id
            AND latest.organization_id=event.organization_id
            AND latest.venture_id IS event.venture_id
        )
        AND event.event_type='granted'
      LIMIT 1
    `).get(actorId, String(row.organization_id));
    if (activeMembership) {
      throw new WorkspaceInvitationError("INVITATION_ALREADY_MEMBER", "This account is already a member of the workspace.");
    }

    const occurredAt = now.toISOString();
    db.prepare("INSERT INTO scope_membership_events(id,actor_id,organization_id,venture_id,event_type,changed_by,reason,occurred_at) VALUES(?,?,?,NULL,'granted',?,?,?)")
      .run(randomUUID(), actorId, String(row.organization_id), actorId, "Accepted workspace invitation", occurredAt);
    recordWorkspaceRole(db, {
      actorId,
      organizationId: String(row.organization_id),
      role: String(row.role) as WorkspaceInvitationRecord["role"],
      state: "granted",
      // Acceptance is the action that actually grants the role; retain the
      // inviter separately on the immutable invitation record.
      changedBy: actorId,
      reason: `Workspace invitation accepted; invited by ${String(row.invited_by)}`,
      occurredAt
    });
    db.prepare("INSERT INTO workspace_invitation_events(id,invitation_id,event_type,actor_id,reason,occurred_at) VALUES(?,?,'accepted',?,'Invitation accepted by matching account',?)")
      .run(randomUUID(), String(row.id), actorId, occurredAt);

    return toInvitation(row, "accepted");
  });

  return transaction();
}
