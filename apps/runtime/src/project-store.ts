import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import { projectCreateSchema, type PrincipalScope, type ProjectRecord } from "@sidon/contracts";
import { assertScopeAccess } from "./organization-store.js";

type Row = Record<string, unknown>;

export class ProjectStoreError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "ProjectStoreError";
  }
}

export function initializeProjectStore(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL,
      venture_id TEXT NOT NULL,
      name TEXT NOT NULL,
      slug TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK(status IN ('active','archived')),
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(venture_id, slug),
      FOREIGN KEY(organization_id, venture_id) REFERENCES ventures(organization_id, id)
    );
    CREATE INDEX IF NOT EXISTS projects_scope_status_idx
      ON projects(organization_id, venture_id, status, created_at);
    CREATE TABLE IF NOT EXISTS project_events (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      project_id TEXT NOT NULL REFERENCES projects(id),
      event_type TEXT NOT NULL CHECK(event_type IN ('created','archived')),
      actor_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      occurred_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS project_events_project_idx ON project_events(project_id, sequence);
    CREATE TRIGGER IF NOT EXISTS projects_identity_no_update
      BEFORE UPDATE OF id, organization_id, venture_id, created_by, created_at ON projects
      BEGIN SELECT RAISE(ABORT, 'project identity and scope are immutable'); END;
    CREATE TRIGGER IF NOT EXISTS projects_no_delete
      BEFORE DELETE ON projects
      BEGIN SELECT RAISE(ABORT, 'project records are retained'); END;
    CREATE TRIGGER IF NOT EXISTS project_events_no_update
      BEFORE UPDATE ON project_events
      BEGIN SELECT RAISE(ABORT, 'project history is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS project_events_no_delete
      BEFORE DELETE ON project_events
      BEGIN SELECT RAISE(ABORT, 'project history is append-only'); END;
  `);
}

function mapProject(row: Row): ProjectRecord {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    ventureId: String(row.venture_id),
    name: String(row.name),
    slug: String(row.slug),
    description: String(row.description),
    status: String(row.status) as ProjectRecord["status"],
    createdBy: String(row.created_by),
    createdAt: String(row.created_at)
  };
}

export function createProject(db: Database.Database, inputValue: unknown, actorId: string, now = new Date().toISOString()): ProjectRecord {
  const input = projectCreateSchema.parse(inputValue);
  return db.transaction(() => {
    assertScopeAccess(db, actorId, input.scope);
    const id = randomUUID();
    try {
      db.prepare(`
        INSERT INTO projects(id,organization_id,venture_id,name,slug,description,status,created_by,created_at)
        VALUES(?,?,?,?,?,?,'active',?,?)
      `).run(id, input.scope.organizationId, input.scope.ventureId, input.name, input.slug, input.description, actorId, now);
    } catch (error) {
      if (error instanceof Error && error.message.includes("UNIQUE")) {
        throw new ProjectStoreError("PROJECT_SLUG_EXISTS", "A project with this slug already exists in the venture.");
      }
      if (error instanceof Error && error.message.includes("FOREIGN KEY")) {
        throw new ProjectStoreError("PROJECT_SCOPE_UNAVAILABLE", "The selected venture is not available.");
      }
      throw error;
    }
    db.prepare(`
      INSERT INTO project_events(id,project_id,event_type,actor_id,payload_json,occurred_at)
      VALUES(?,?,'created',?,?,?)
    `).run(randomUUID(), id, actorId, JSON.stringify({ name: input.name, slug: input.slug }), now);
    return mapProject(db.prepare("SELECT * FROM projects WHERE id=?").get(id) as Row);
  })();
}

export function listProjects(db: Database.Database, scope: PrincipalScope, actorId: string, includeArchived = false): ProjectRecord[] {
  assertScopeAccess(db, actorId, scope);
  const rows = db.prepare(`
    SELECT * FROM projects
    WHERE organization_id=? AND venture_id=? AND (?=1 OR status='active')
    ORDER BY created_at, id
  `).all(scope.organizationId, scope.ventureId, includeArchived ? 1 : 0) as Row[];
  return rows.map(mapProject);
}
