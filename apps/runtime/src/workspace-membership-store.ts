import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import type { WorkspaceMemberRecord } from "@sidon/contracts";
import { getWorkspaceRole, recordWorkspaceRole } from "./workspace-authorization.js";

type Row = Record<string, unknown>;

export class WorkspaceMembershipError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "WorkspaceMembershipError";
  }
}

export function listWorkspaceMembers(db: Database.Database, organizationId: string): WorkspaceMemberRecord[] {
  const rows = db.prepare(`
    WITH latest_memberships AS (
      SELECT actor_id, venture_id, event_type, occurred_at,
        ROW_NUMBER() OVER (PARTITION BY actor_id, venture_id ORDER BY sequence DESC) AS position
      FROM scope_membership_events WHERE organization_id=?
    )
    SELECT actor_id, MIN(occurred_at) AS joined_at
    FROM latest_memberships
    WHERE position=1 AND event_type='granted'
    GROUP BY actor_id
    ORDER BY actor_id
  `).all(organizationId) as Row[];
  const identityQuery = db.prepare("SELECT display_name,email FROM human_identities WHERE id=?");
  return rows.flatMap(row => {
    const actorId = String(row.actor_id);
    const role = getWorkspaceRole(db, actorId, organizationId);
    const identity = identityQuery.get(actorId) as Row | undefined;
    if (!role || !identity) return [];
    const roleEvent = db.prepare(`
      SELECT occurred_at FROM workspace_role_events
      WHERE actor_id=? AND organization_id=? AND event_type='granted'
      ORDER BY sequence ASC LIMIT 1
    `).get(actorId, organizationId) as Row | undefined;
    return [{
      actorId,
      displayName: String(identity.display_name),
      email: String(identity.email),
      role,
      joinedAt: String(roleEvent?.occurred_at ?? row.joined_at)
    }];
  });
}

export function removeWorkspaceMember(
  db: Database.Database,
  actorId: string,
  organizationId: string,
  changedBy: string,
  reason: string,
  now = new Date()
): void {
  // Read the effective role and active membership set inside the same write
  // transaction as the revocations. This prevents a membership change between
  // the authorization snapshot and the append-only events being written.
  const transaction = db.transaction(() => {
    const role = getWorkspaceRole(db, actorId, organizationId);
    if (!role) {
      throw new WorkspaceMembershipError("WORKSPACE_MEMBER_NOT_FOUND", "The account is not an active member of this workspace.");
    }
    const activeMemberships = db.prepare(`
      SELECT venture_id FROM (
        SELECT venture_id, event_type,
          ROW_NUMBER() OVER (PARTITION BY venture_id ORDER BY sequence DESC) AS position
        FROM scope_membership_events
        WHERE actor_id=? AND organization_id=?
      ) WHERE position=1 AND event_type='granted'
    `).all(actorId, organizationId) as Row[];
    if (activeMemberships.length === 0) {
      throw new WorkspaceMembershipError("WORKSPACE_MEMBER_NOT_FOUND", "The account has no active workspace membership.");
    }

    const occurredAt = now.toISOString();
    const revokeMembership = db.prepare(`
      INSERT INTO scope_membership_events
        (id,actor_id,organization_id,venture_id,event_type,changed_by,reason,occurred_at)
      VALUES(?,?,?,?, 'revoked',?,?,?)
    `);
    for (const membership of activeMemberships) {
      revokeMembership.run(randomUUID(), actorId, organizationId, membership.venture_id ?? null, changedBy, reason, occurredAt);
    }
    recordWorkspaceRole(db, {
      actorId,
      organizationId,
      role,
      state: "revoked",
      changedBy,
      reason,
      occurredAt
    });
  });
  transaction();
}
