import { randomUUID } from "node:crypto";
import { recordOrganizationWorkspaceMembership } from "./workspace-membership-registry.js";
import Database from "better-sqlite3";

export type WorkspaceRole = "owner" | "administrator" | "manager" | "member" | "guest";
export type WorkspacePermission =
  | "task.read" | "task.create"
  | "operation.read" | "operation.create"
  | "conversation.read" | "conversation.create"
  | "knowledge.read" | "knowledge.create"
  | "agent.read" | "agent.manage"
  | "procedure.read" | "procedure.create" | "procedure.review" | "procedure.publish.approve"
  | "knowledge.review"
  | "project.read" | "project.manage"
  | "workspace.members.manage" | "workspace.roles.assign" | "venture.manage";

type Row = Record<string, unknown>;

const rolePermissions: Record<WorkspaceRole, ReadonlySet<WorkspacePermission>> = {
  owner: new Set([
    "task.read", "task.create", "operation.read", "operation.create",
    "conversation.read", "conversation.create", "knowledge.read", "knowledge.create",
    "agent.read", "agent.manage", "procedure.read", "procedure.create", "procedure.review", "procedure.publish.approve", "knowledge.review",
    "workspace.members.manage", "workspace.roles.assign", "venture.manage", "project.read", "project.manage"
  ]),
  administrator: new Set([
    "task.read", "task.create", "operation.read", "operation.create",
    "conversation.read", "conversation.create", "knowledge.read", "knowledge.create",
    "agent.read", "agent.manage", "procedure.read", "procedure.create", "procedure.review", "procedure.publish.approve", "knowledge.review",
    "workspace.members.manage", "venture.manage", "project.read", "project.manage"
  ]),
  manager: new Set([
    "task.read", "task.create", "operation.read", "operation.create",
    "conversation.read", "conversation.create", "knowledge.read", "knowledge.create",
    "agent.read", "procedure.read", "procedure.create", "project.read", "project.manage"
  ]),
  member: new Set([
    "task.read", "task.create", "operation.read", "operation.create",
    "conversation.read", "conversation.create", "knowledge.read", "procedure.read", "project.read"
  ]),
  guest: new Set([
    "task.read", "operation.read", "conversation.read", "project.read"
  ])
};

export class WorkspaceAuthorizationError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "WorkspaceAuthorizationError";
  }
}

export function initializeWorkspaceAuthorization(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS workspace_role_events (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      actor_id TEXT NOT NULL,
      organization_id TEXT NOT NULL REFERENCES organizations(id),
      role TEXT NOT NULL CHECK(role IN ('owner','administrator','manager','member','guest')),
      event_type TEXT NOT NULL CHECK(event_type IN ('granted','revoked')),
      changed_by TEXT NOT NULL,
      reason TEXT NOT NULL,
      occurred_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS workspace_role_lookup_idx
      ON workspace_role_events(actor_id, organization_id, sequence DESC);
    CREATE TRIGGER IF NOT EXISTS workspace_role_events_no_update
      BEFORE UPDATE ON workspace_role_events BEGIN
      SELECT RAISE(ABORT, 'workspace role history is append-only');
    END;
    CREATE TRIGGER IF NOT EXISTS workspace_role_events_no_delete
      BEFORE DELETE ON workspace_role_events BEGIN
      SELECT RAISE(ABORT, 'workspace role history is append-only');
    END;
  `);

  const now = new Date().toISOString();
  const seed = db.transaction(() => {
    const organizations = db.prepare("SELECT id,created_by FROM organizations").all() as Row[];
    const insert = db.prepare(`
      INSERT INTO workspace_role_events
        (id,actor_id,organization_id,role,event_type,changed_by,reason,occurred_at)
      VALUES(?,?,?,?, 'granted',?,?,?)
    `);
    for (const organization of organizations) {
      const organizationId = String(organization.id);
      const creatorId = String(organization.created_by);
      const creatorRole = db.prepare(
        "SELECT 1 FROM workspace_role_events WHERE actor_id=? AND organization_id=? LIMIT 1"
      ).get(creatorId, organizationId);
      if (!creatorRole) {
        insert.run(randomUUID(), creatorId, organizationId, "owner", creatorId, "Workspace creator ownership", now);
      }

      const activeMembers = db.prepare(`
        SELECT DISTINCT event.actor_id
        FROM scope_membership_events AS event
        WHERE event.organization_id=?
          AND event.sequence=(
            SELECT MAX(latest.sequence) FROM scope_membership_events AS latest
            WHERE latest.actor_id=event.actor_id
              AND latest.organization_id=event.organization_id
              AND latest.venture_id IS event.venture_id
          )
          AND event.event_type='granted'
      `).all(organizationId) as Row[];

      for (const member of activeMembers) {
        const actorId = String(member.actor_id);
        if (actorId === creatorId) continue;
        const existing = db.prepare(
          "SELECT 1 FROM workspace_role_events WHERE actor_id=? AND organization_id=? LIMIT 1"
        ).get(actorId, organizationId);
        if (!existing) {
          insert.run(randomUUID(), actorId, organizationId, "member", creatorId, "Legacy active membership migrated to member role", now);
        }
      }
    }
  });
  seed();
}

export function getWorkspaceRole(db: Database.Database, actorId: string, organizationId: string): WorkspaceRole | null {
  const row = db.prepare(`
    SELECT role,event_type FROM workspace_role_events
    WHERE actor_id=? AND organization_id=? ORDER BY sequence DESC LIMIT 1
  `).get(actorId, organizationId) as Row | undefined;
  if (!row || row.event_type !== "granted") return null;
  return String(row.role) as WorkspaceRole;
}

export function listWorkspacePermissions(
  db: Database.Database,
  actorId: string,
  organizationId: string
): WorkspacePermission[] {
  assertIdentityActiveWhenStatusStorePresent(db, actorId);
  const role = getWorkspaceRole(db, actorId, organizationId);
  return role ? [...rolePermissions[role]] : [];
}

function assertIdentityActiveWhenStatusStorePresent(db: Database.Database, actorId: string): void {
  const statusStore = db.prepare(
    "SELECT 1 FROM sqlite_master WHERE type='table' AND name='identity_status_events'"
  ).get();
  // Isolated domain-store tests may omit the identity subsystem. The runtime
  // always initializes it, so production authorization fails closed.
  if (!statusStore) return;
  const status = db.prepare(
    "SELECT status FROM identity_status_events WHERE identity_id=? ORDER BY sequence DESC LIMIT 1"
  ).get(actorId) as Row | undefined;
  if (status?.status !== "active") {
    throw new WorkspaceAuthorizationError("IDENTITY_NOT_ACTIVE", "The authenticated identity is not active.");
  }
}

export function assertWorkspacePermission(
  db: Database.Database,
  actorId: string,
  organizationId: string,
  permission: WorkspacePermission
): WorkspaceRole {
  assertIdentityActiveWhenStatusStorePresent(db, actorId);
  const role = getWorkspaceRole(db, actorId, organizationId);
  if (!role) {
    throw new WorkspaceAuthorizationError("WORKSPACE_MEMBERSHIP_REQUIRED", "An active workspace role is required for this action.");
  }
  if (!rolePermissions[role].has(permission)) {
    throw new WorkspaceAuthorizationError("WORKSPACE_PERMISSION_DENIED", "Your workspace role does not permit this action.");
  }
  return role;
}

/** Append-only role change primitive. Callers must authorize the grantor before using it. */
export function recordWorkspaceRole(
  db: Database.Database,
  input: {
    actorId: string;
    organizationId: string;
    role: WorkspaceRole;
    state: "granted" | "revoked";
    changedBy: string;
    reason: string;
    occurredAt?: string;
  }
): void {
  if (input.state === "granted") {
    assertIdentityActiveWhenStatusStorePresent(db, input.actorId);
  }
  const organization = db.prepare("SELECT 1 FROM organizations WHERE id=? AND status='active'").get(input.organizationId);
  if (!organization) {
    throw new WorkspaceAuthorizationError("WORKSPACE_UNAVAILABLE", "The workspace is not available.");
  }
  const currentRole = getWorkspaceRole(db, input.actorId, input.organizationId);
  const removesOwner = currentRole === "owner" && (input.state === "revoked" || input.role !== "owner");
  if (removesOwner) {
    const owners = db.prepare(`
      SELECT COUNT(*) AS count FROM (
        SELECT actor_id, role, event_type,
          ROW_NUMBER() OVER (PARTITION BY actor_id ORDER BY sequence DESC) AS position
        FROM workspace_role_events WHERE organization_id=?
      ) WHERE position=1 AND role='owner' AND event_type='granted'
    `).get(input.organizationId) as Row;
    if (Number(owners.count) <= 1) {
      throw new WorkspaceAuthorizationError("LAST_WORKSPACE_OWNER", "A workspace must retain at least one active owner.");
    }
  }
  const occurredAt = input.occurredAt ?? new Date().toISOString();
  db.prepare(`
    INSERT INTO workspace_role_events
      (id,actor_id,organization_id,role,event_type,changed_by,reason,occurred_at)
    VALUES(?,?,?,?,?,?,?,?)
  `).run(
    randomUUID(), input.actorId, input.organizationId, input.role, input.state,
    input.changedBy, input.reason, occurredAt
  );
  recordOrganizationWorkspaceMembership(db, {
    actorId: input.actorId,
    organizationId: input.organizationId,
    role: input.role,
    state: input.state,
    changedBy: input.changedBy,
    reason: input.reason,
    occurredAt
  });
}
