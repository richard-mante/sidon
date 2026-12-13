import Database from "better-sqlite3";
import type { WorkspaceRole } from "./workspace-authorization.js";

type Row = Record<string, unknown>;

export type WorkspaceKind = "personal" | "organization";
export type WorkspaceStatus = "active" | "suspended" | "archived";

export type WorkspaceRecord = {
  id: string;
  kind: WorkspaceKind;
  name: string;
  status: WorkspaceStatus;
  createdBy: string;
  createdAt: string;
  organizationId: string | null;
};

/**
 * First-class tenant identity registry.
 *
 * Legacy organization IDs are deliberately reused as organization-workspace IDs
 * during the additive migration. This gives existing scoped resources a stable
 * mapping without rewriting their foreign keys or membership history.
 */
export function initializeWorkspaceRegistry(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS workspaces (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL CHECK(kind IN ('personal','organization')),
      name TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('active','suspended','archived')),
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      organization_id TEXT UNIQUE REFERENCES organizations(id),
      CHECK (
        (kind = 'organization' AND organization_id IS NOT NULL)
        OR (kind = 'personal' AND organization_id IS NULL)
      )
    );
    CREATE INDEX IF NOT EXISTS workspaces_kind_status_idx
      ON workspaces(kind, status, created_at);
    CREATE TRIGGER IF NOT EXISTS workspaces_identity_no_update
      BEFORE UPDATE OF id, kind, organization_id, created_by, created_at ON workspaces
      BEGIN SELECT RAISE(ABORT, 'workspace identity and legacy mapping are immutable'); END;
    CREATE TRIGGER IF NOT EXISTS workspaces_no_delete
      BEFORE DELETE ON workspaces
      BEGIN SELECT RAISE(ABORT, 'workspace records are retained'); END;
  `);

  // Backfill is deterministic and idempotent. Existing organization/venture
  // records and append-only membership/role events remain untouched.
  db.prepare(`
    INSERT OR IGNORE INTO workspaces
      (id, kind, name, status, created_by, created_at, organization_id)
    SELECT id, 'organization', name, status, created_by, created_at, id
    FROM organizations
    ORDER BY created_at, id
  `).run();
}

export function createOrganizationWorkspaceRecord(
  db: Database.Database,
  input: {
    id: string;
    name: string;
    status: "active" | "suspended";
    createdBy: string;
    createdAt: string;
  }
): void {
  const registry = db.prepare(
    "SELECT 1 FROM sqlite_master WHERE type='table' AND name='workspaces'"
  ).get();
  if (!registry) return;
  db.prepare(`
    INSERT OR IGNORE INTO workspaces
      (id, kind, name, status, created_by, created_at, organization_id)
    VALUES(?, 'organization', ?, ?, ?, ?, ?)
  `).run(input.id, input.name, input.status, input.createdBy, input.createdAt, input.id);
}

function toWorkspace(row: Row): WorkspaceRecord {
  return {
    id: String(row.id),
    kind: String(row.kind) as WorkspaceKind,
    name: String(row.name),
    status: String(row.status) as WorkspaceStatus,
    createdBy: String(row.created_by),
    createdAt: String(row.created_at),
    organizationId: row.organization_id === null ? null : String(row.organization_id)
  };
}

export function getWorkspaceById(db: Database.Database, workspaceId: string): WorkspaceRecord | null {
  const row = db.prepare("SELECT * FROM workspaces WHERE id=?").get(workspaceId) as Row | undefined;
  return row ? toWorkspace(row) : null;
}

export function getOrganizationWorkspace(db: Database.Database, organizationId: string): WorkspaceRecord | null {
  const row = db.prepare("SELECT * FROM workspaces WHERE organization_id=? AND kind='organization'").get(organizationId) as Row | undefined;
  return row ? toWorkspace(row) : null;
}

export function listOrganizationWorkspaces(db: Database.Database, organizationIds: string[]): WorkspaceRecord[] {
  if (organizationIds.length === 0) return [];
  const placeholders = organizationIds.map(() => "?").join(",");
  const rows = db.prepare(`
    SELECT * FROM workspaces
    WHERE kind='organization' AND organization_id IN (${placeholders})
    ORDER BY created_at, id
  `).all(...organizationIds) as Row[];
  return rows.map(toWorkspace);
}

export type AccessibleWorkspaceRecord = WorkspaceRecord & { role: WorkspaceRole };

/**
 * Lists active workspaces with a current canonical membership grant. The
 * authenticated principal is checked by the request boundary; this query
 * deliberately does not infer or select a default workspace.
 */
export function listAccessibleWorkspaces(db: Database.Database, actorId: string): AccessibleWorkspaceRecord[] {
  const rows = db.prepare(`
    WITH latest_roles AS (
      SELECT actor_id, organization_id, role, event_type,
        ROW_NUMBER() OVER (
          PARTITION BY actor_id, organization_id ORDER BY sequence DESC
        ) AS position
      FROM workspace_role_events
      WHERE actor_id=?
    )
    SELECT workspace.*, latest_roles.role
    FROM workspaces AS workspace
    JOIN organizations AS organization
      ON organization.id=workspace.organization_id
    JOIN latest_roles
      ON latest_roles.organization_id=organization.id
      AND latest_roles.position=1
      AND latest_roles.event_type='granted'
    WHERE workspace.kind='organization'
      AND workspace.status='active'
      AND organization.status='active'
      AND EXISTS (
        SELECT 1 FROM scope_membership_events AS membership
        WHERE membership.actor_id=?
          AND membership.organization_id=organization.id
          AND membership.sequence=(
            SELECT MAX(latest.sequence)
            FROM scope_membership_events AS latest
            WHERE latest.actor_id=membership.actor_id
              AND latest.organization_id=membership.organization_id
              AND latest.venture_id IS membership.venture_id
          )
          AND membership.event_type='granted'
          AND (
            membership.venture_id IS NULL
            OR EXISTS (
              SELECT 1 FROM ventures
              WHERE ventures.id=membership.venture_id
                AND ventures.organization_id=organization.id
                AND ventures.status='active'
            )
          )
      )
    ORDER BY workspace.created_at, workspace.id
  `).all(actorId, actorId) as Row[];
  return rows.map(row => ({ ...toWorkspace(row), role: String(row.role) as WorkspaceRole }));
}
