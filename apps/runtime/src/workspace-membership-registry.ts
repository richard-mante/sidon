import { createHash, randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import type { WorkspaceRole } from "./workspace-authorization.js";

type Row = Record<string, unknown>;

export type WorkspaceMembershipRecord = {
  workspaceId: string;
  actorId: string;
  role: WorkspaceRole;
  status: "active" | "revoked";
  changedBy: string;
  reason: string;
  occurredAt: string;
};

/**
 * Canonical, append-only membership history for first-class workspaces.
 * Migration backfills current organization access from the legacy scope and
 * role event streams; those legacy streams remain authoritative for venture
 * resource authorization until that compatibility layer is migrated.
 */
export function initializeWorkspaceMembershipRegistry(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS workspace_membership_events (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id),
      actor_id TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('owner','administrator','manager','member','guest')),
      event_type TEXT NOT NULL CHECK(event_type IN ('granted','revoked')),
      changed_by TEXT NOT NULL,
      reason TEXT NOT NULL,
      occurred_at TEXT NOT NULL,
      source TEXT NOT NULL CHECK(source IN ('legacy_backfill','runtime'))
    );
    CREATE INDEX IF NOT EXISTS workspace_membership_latest_idx
      ON workspace_membership_events(workspace_id, actor_id, sequence DESC);
    CREATE INDEX IF NOT EXISTS workspace_membership_actor_idx
      ON workspace_membership_events(actor_id, sequence DESC);
    CREATE TRIGGER IF NOT EXISTS workspace_membership_events_no_update
      BEFORE UPDATE ON workspace_membership_events
      BEGIN SELECT RAISE(ABORT, 'workspace membership history is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS workspace_membership_events_no_delete
      BEFORE DELETE ON workspace_membership_events
      BEGIN SELECT RAISE(ABORT, 'workspace membership history is append-only'); END;
  `);

  // Snapshot the current effective membership and role for every legacy
  // organization. Venture membership grants access to its parent workspace;
  // a revoked organization-level membership does not erase a separate active
  // venture membership, matching the existing assertScopeAccess semantics.
  db.exec(`
    WITH latest_roles AS (
      SELECT actor_id, organization_id, role, event_type, changed_by, reason, occurred_at,
        ROW_NUMBER() OVER (
          PARTITION BY actor_id, organization_id ORDER BY sequence DESC
        ) AS position
      FROM workspace_role_events
    ),
    latest_scope_memberships AS (
      SELECT actor_id, organization_id, venture_id, event_type,
        ROW_NUMBER() OVER (
          PARTITION BY actor_id, organization_id, venture_id ORDER BY sequence DESC
        ) AS position
      FROM scope_membership_events
    ),
    effective_memberships AS (
      SELECT membership.actor_id, membership.organization_id
      FROM latest_scope_memberships AS membership
      WHERE membership.position=1
        AND membership.event_type='granted'
        AND (
          membership.venture_id IS NULL
          OR EXISTS (
            SELECT 1 FROM ventures
            WHERE ventures.id=membership.venture_id
              AND ventures.organization_id=membership.organization_id
              AND ventures.status='active'
          )
        )
      GROUP BY membership.actor_id, membership.organization_id
    )
    INSERT INTO workspace_membership_events
      (id, workspace_id, actor_id, role, event_type, changed_by, reason, occurred_at, source)
    SELECT lower(hex(randomblob(16))), workspace.id, roles.actor_id, roles.role,
      'granted', roles.changed_by, roles.reason,
      roles.occurred_at, 'legacy_backfill'
    FROM latest_roles AS roles
    JOIN effective_memberships AS membership
      ON membership.actor_id=roles.actor_id
      AND membership.organization_id=roles.organization_id
    JOIN workspaces AS workspace
      ON workspace.organization_id=roles.organization_id
      AND workspace.kind='organization'
    WHERE roles.position=1
      AND roles.event_type='granted'
      AND NOT EXISTS (
        SELECT 1 FROM workspace_membership_events AS existing
        WHERE existing.workspace_id=workspace.id
          AND existing.actor_id=roles.actor_id
      );
  `);
}

export class WorkspaceMembershipRegistryError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "WorkspaceMembershipRegistryError";
  }
}

export function initializePersonalWorkspaceRegistry(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS personal_workspace_owners (
      actor_id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL UNIQUE REFERENCES workspaces(id),
      created_at TEXT NOT NULL
    );
    CREATE TRIGGER IF NOT EXISTS personal_workspace_owners_no_update
      BEFORE UPDATE ON personal_workspace_owners
      BEGIN SELECT RAISE(ABORT, 'personal workspace ownership is immutable'); END;
    CREATE TRIGGER IF NOT EXISTS personal_workspace_owners_no_delete
      BEFORE DELETE ON personal_workspace_owners
      BEGIN SELECT RAISE(ABORT, 'personal workspace ownership is retained'); END;
  `);
}

export function createPersonalWorkspace(
  db: Database.Database,
  actor: { type: "founder" | "human"; id: string },
  name: string,
  now = new Date().toISOString()
): {
  id: string;
  kind: "personal";
  name: string;
  status: "active";
  createdBy: string;
  createdAt: string;
  organizationId: null;
  role: "owner";
} {
  if (actor.type === "founder" && actor.id !== "founder:local") {
    throw new WorkspaceMembershipRegistryError("PERSONAL_WORKSPACE_FORBIDDEN", "The authenticated founder identity is not available.");
  }
  const workspaceId = `personal_${createHash("sha256").update(actor.id).digest("hex").slice(0, 40)}`;
  const transaction = db.transaction(() => {
    if (actor.type === "human") {
      const identity = db.prepare(`
        SELECT identity.id,
          (SELECT status FROM identity_status_events
            WHERE identity_id=identity.id ORDER BY sequence DESC LIMIT 1) AS status
        FROM human_identities AS identity
        WHERE identity.id=?
      `).get(actor.id) as { id: string; status: string | null } | undefined;
      if (!identity || identity.status !== "active") {
        throw new WorkspaceMembershipRegistryError("IDENTITY_NOT_ACTIVE", "Only an active identity can create a personal workspace.");
      }
    }
    const existing = db.prepare(`
      SELECT workspace.id, workspace.kind, workspace.name, workspace.status,
        workspace.created_by, workspace.created_at, workspace.organization_id
      FROM personal_workspace_owners AS owner
      JOIN workspaces AS workspace ON workspace.id=owner.workspace_id
      WHERE owner.actor_id=?
    `).get(actor.id) as Row | undefined;
    if (existing) {
      if (existing.kind !== "personal" || existing.organization_id !== null || existing.status !== "active") {
        throw new WorkspaceMembershipRegistryError("PERSONAL_WORKSPACE_MAPPING_INVALID", "The personal workspace ownership record is inconsistent.");
      }
      const membership = db.prepare(`
        SELECT role, event_type FROM workspace_membership_events
        WHERE workspace_id=? AND actor_id=?
        ORDER BY sequence DESC LIMIT 1
      `).get(String(existing.id), actor.id) as { role: string; event_type: string } | undefined;
      if (!membership || membership.role !== "owner" || membership.event_type !== "granted") {
        throw new WorkspaceMembershipRegistryError("PERSONAL_WORKSPACE_MEMBERSHIP_INVALID", "The personal workspace owner membership is not active.");
      }
      return {
        id: String(existing.id),
        kind: "personal" as const,
        name: String(existing.name),
        status: String(existing.status) as "active",
        createdBy: String(existing.created_by),
        createdAt: String(existing.created_at),
        organizationId: null,
        role: "owner" as const
      };
    }

    db.prepare(`
      INSERT OR IGNORE INTO workspaces
        (id, kind, name, status, created_by, created_at, organization_id)
      VALUES(?, 'personal', ?, 'active', ?, ?, NULL)
    `).run(workspaceId, name, actor.id, now);
    const workspace = db.prepare("SELECT id, kind FROM workspaces WHERE id=?").get(workspaceId) as { id: string; kind: string } | undefined;
    if (!workspace || workspace.kind !== "personal") {
      throw new WorkspaceMembershipRegistryError("PERSONAL_WORKSPACE_ID_CONFLICT", "The personal workspace identifier is already assigned to another workspace.");
    }
    db.prepare("INSERT OR IGNORE INTO personal_workspace_owners(actor_id,workspace_id,created_at) VALUES(?,?,?)")
      .run(actor.id, workspaceId, now);
    const owner = db.prepare("SELECT workspace_id FROM personal_workspace_owners WHERE actor_id=?").get(actor.id) as { workspace_id: string } | undefined;
    if (!owner || owner.workspace_id !== workspaceId) {
      throw new WorkspaceMembershipRegistryError("PERSONAL_WORKSPACE_OWNER_CONFLICT", "A personal workspace already exists for this identity.");
    }
    const membership = db.prepare(
      "SELECT 1 FROM workspace_membership_events WHERE workspace_id=? AND actor_id=? LIMIT 1"
    ).get(workspaceId, actor.id);
    if (!membership) {
      recordCanonicalWorkspaceMembership(db, {
        workspaceId,
        actorId: actor.id,
        role: "owner",
        state: "granted",
        changedBy: actor.id,
        reason: "Personal workspace created",
        occurredAt: now
      });
    }
    return {
      id: workspaceId,
      kind: "personal" as const,
      name,
      status: "active" as const,
      createdBy: actor.id,
      createdAt: now,
      organizationId: null,
      role: "owner" as const
    };
  });
  return transaction.immediate();
}

export function recordCanonicalWorkspaceMembership(
  db: Database.Database,
  input: {
    workspaceId: string;
    actorId: string;
    role: WorkspaceRole;
    state: "granted" | "revoked";
    changedBy: string;
    reason: string;
    occurredAt: string;
  }
): void {
  const table = db.prepare(
    "SELECT 1 FROM sqlite_master WHERE type='table' AND name='workspace_membership_events'"
  ).get();
  if (!table) return;

  db.prepare(`
    INSERT INTO workspace_membership_events
      (id, workspace_id, actor_id, role, event_type, changed_by, reason, occurred_at, source)
    VALUES(?,?,?,?,?,?,?,?,'runtime')
  `).run(
    randomUUID(),
    input.workspaceId,
    input.actorId,
    input.role,
    input.state,
    input.changedBy,
    input.reason,
    input.occurredAt
  );
}

export function recordOrganizationWorkspaceMembership(
  db: Database.Database,
  input: {
    actorId: string;
    organizationId: string;
    role: WorkspaceRole;
    state: "granted" | "revoked";
    changedBy: string;
    reason: string;
    occurredAt: string;
  }
): void {
  const registry = db.prepare(
    "SELECT 1 FROM sqlite_master WHERE type='table' AND name='workspaces'"
  ).get();
  if (!registry) return;
  const workspace = db.prepare(
    "SELECT id FROM workspaces WHERE organization_id=? AND kind='organization'"
  ).get(input.organizationId) as { id: string } | undefined;
  if (!workspace) return;
  recordCanonicalWorkspaceMembership(db, { ...input, workspaceId: workspace.id });
}

function toMembership(row: Row): WorkspaceMembershipRecord {
  return {
    workspaceId: String(row.workspace_id),
    actorId: String(row.actor_id),
    role: String(row.role) as WorkspaceRole,
    status: String(row.event_type) === "granted" ? "active" : "revoked",
    changedBy: String(row.changed_by),
    reason: String(row.reason),
    occurredAt: String(row.occurred_at)
  };
}

export function getWorkspaceMembership(
  db: Database.Database,
  workspaceId: string,
  actorId: string
): WorkspaceMembershipRecord | null {
  const row = db.prepare(`
    SELECT * FROM workspace_membership_events
    WHERE workspace_id=? AND actor_id=?
    ORDER BY sequence DESC LIMIT 1
  `).get(workspaceId, actorId) as Row | undefined;
  return row ? toMembership(row) : null;
}

export function listCurrentWorkspaceMemberships(
  db: Database.Database,
  actorId: string
): WorkspaceMembershipRecord[] {
  const rows = db.prepare(`
    SELECT event.* FROM workspace_membership_events AS event
    WHERE event.actor_id=?
      AND event.sequence=(
        SELECT MAX(latest.sequence)
        FROM workspace_membership_events AS latest
        WHERE latest.workspace_id=event.workspace_id
          AND latest.actor_id=event.actor_id
      )
      AND event.event_type='granted'
    ORDER BY event.occurred_at, event.workspace_id
  `).all(actorId) as Row[];
  return rows.map(toMembership);
}
