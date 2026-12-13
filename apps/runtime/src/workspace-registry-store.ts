import Database from "better-sqlite3";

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
