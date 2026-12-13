import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";

type ForeignKeyRow = { table: string; from: string; to: string };

const taskTableSql = (tableName: string) => `
  CREATE TABLE IF NOT EXISTS ${tableName} (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL,
    venture_id TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL CHECK(status='queued'),
    idempotency_key TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY(organization_id, venture_id) REFERENCES ventures(organization_id, id),
    UNIQUE(organization_id, venture_id, idempotency_key)
  )
`;

function hasScopeForeignKey(db: Database.Database): boolean {
  const keys = db.pragma("foreign_key_list(tasks)") as ForeignKeyRow[];
  return keys.some(key => key.table === "ventures" && key.from === "organization_id" && key.to === "organization_id")
    && keys.some(key => key.table === "ventures" && key.from === "venture_id" && key.to === "id");
}

export function initializeTaskStore(db: Database.Database): void {
  db.exec(taskTableSql("tasks"));
  if (!hasScopeForeignKey(db)) {
    db.pragma("foreign_keys = OFF");
    try {
      const migrate = db.transaction(() => {
        db.exec(taskTableSql("tasks_migrated"));
        db.exec(`
          INSERT INTO tasks_migrated(id, organization_id, venture_id, title, description, status, idempotency_key, created_at, updated_at)
          SELECT id, organization_id, venture_id, title, description, status, idempotency_key, created_at, updated_at FROM tasks
        `);
        const violations = db.pragma("foreign_key_check(tasks_migrated)") as unknown[];
        if (violations.length > 0) throw new Error("Existing tasks contain an invalid organization/venture reference.");
        db.exec("DROP TABLE tasks");
        db.exec("ALTER TABLE tasks_migrated RENAME TO tasks");
      });
      migrate.immediate();
    } finally {
      db.pragma("foreign_keys = ON");
    }
  }
  db.exec("CREATE INDEX IF NOT EXISTS tasks_created_at_idx ON tasks(created_at DESC)");
}


/** Rebuilds legacy global idempotency uniqueness into a workspace-scoped key. */
export function migrateTaskIdempotencyScope(db: Database.Database): void {
  const migrate = db.transaction(() => {
    db.exec(taskTableSql("tasks_migrated"));
    db.exec(`
      INSERT INTO tasks_migrated(id, organization_id, venture_id, title, description, status, idempotency_key, created_at, updated_at)
      SELECT id, organization_id, venture_id, title, description, status, idempotency_key, created_at, updated_at
      FROM tasks
    `);
    const violations = db.pragma("foreign_key_check(tasks_migrated)") as unknown[];
    if (violations.length > 0) throw new Error("Existing tasks contain an invalid organization/venture reference.");
    db.exec("DROP TABLE tasks");
    db.exec("ALTER TABLE tasks_migrated RENAME TO tasks");
    db.exec("CREATE INDEX IF NOT EXISTS tasks_created_at_idx ON tasks(created_at DESC)");
  });
  migrate.immediate();
}


/**
 * Adds a canonical workspace owner to task rows while retaining nullable
 * organisation/venture references for legacy venture-scoped tasks.
 */
export function migrateTasksToWorkspaceContext(db: Database.Database): void {
  db.exec(`
    CREATE TABLE tasks_workspace_migrated (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id),
      organization_id TEXT,
      venture_id TEXT,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK(status='queued'),
      idempotency_key TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      CHECK (
        (organization_id IS NULL AND venture_id IS NULL)
        OR (organization_id IS NOT NULL AND venture_id IS NOT NULL)
      ),
      FOREIGN KEY(organization_id, venture_id) REFERENCES ventures(organization_id, id)
    );
    INSERT INTO tasks_workspace_migrated
      (id, workspace_id, organization_id, venture_id, title, description, status, idempotency_key, created_at, updated_at)
    SELECT id, organization_id, organization_id, venture_id, title, description, status, idempotency_key, created_at, updated_at
    FROM tasks;
  `);
  const violations = db.pragma("foreign_key_check(tasks_workspace_migrated)") as unknown[];
  if (violations.length > 0) {
    throw new Error("Existing tasks contain an invalid workspace or organization/venture reference.");
  }
  db.exec(`
    DROP TABLE tasks;
    ALTER TABLE tasks_workspace_migrated RENAME TO tasks;
    CREATE UNIQUE INDEX tasks_legacy_idempotency_idx
      ON tasks(organization_id, venture_id, idempotency_key)
      WHERE organization_id IS NOT NULL;
    CREATE UNIQUE INDEX tasks_workspace_idempotency_idx
      ON tasks(workspace_id, idempotency_key)
      WHERE organization_id IS NULL;
    CREATE INDEX tasks_created_at_idx ON tasks(created_at DESC);
    CREATE INDEX tasks_workspace_created_at_idx ON tasks(workspace_id, created_at DESC);
    CREATE INDEX tasks_scope_created_at_idx ON tasks(organization_id, venture_id, created_at DESC);
  `);
}

export type WorkspaceTaskRecord = {
  id: string;
  workspaceId: string;
  title: string;
  description: string;
  status: "queued";
  createdAt: string;
  updatedAt: string;
};

export function createWorkspaceTask(
  db: Database.Database,
  input: {
    workspaceId: string;
    title: string;
    description: string;
    idempotencyKey: string;
  },
  now = new Date().toISOString()
): { task: WorkspaceTaskRecord; replayed: boolean } {
  const existing = db.prepare(`
    SELECT * FROM tasks
    WHERE workspace_id=? AND organization_id IS NULL AND idempotency_key=?
  `).get(input.workspaceId, input.idempotencyKey) as Record<string, unknown> | undefined;
  if (existing) {
    if (existing.title !== input.title || existing.description !== input.description) {
      throw new Error("IDEMPOTENCY_CONFLICT");
    }
    return { task: mapWorkspaceTask(existing), replayed: true };
  }
  const id = randomUUID();
  db.prepare(`
    INSERT INTO tasks
      (id, workspace_id, organization_id, venture_id, title, description, status, idempotency_key, created_at, updated_at)
    VALUES(?,?,NULL,NULL,?,?,'queued',?,?,?)
  `).run(id, input.workspaceId, input.title, input.description, input.idempotencyKey, now, now);
  const row = db.prepare("SELECT * FROM tasks WHERE id=?").get(id) as Record<string, unknown>;
  return { task: mapWorkspaceTask(row), replayed: false };
}

export function listWorkspaceTasks(
  db: Database.Database,
  workspaceId: string,
  limit = 50
): WorkspaceTaskRecord[] {
  const rows = db.prepare(`
    SELECT * FROM tasks
    WHERE workspace_id=? AND organization_id IS NULL
    ORDER BY created_at DESC, id DESC
    LIMIT ?
  `).all(workspaceId, limit) as Record<string, unknown>[];
  return rows.map(mapWorkspaceTask);
}

function mapWorkspaceTask(row: Record<string, unknown>): WorkspaceTaskRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    title: String(row.title),
    description: String(row.description),
    status: "queued",
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at)
  };
}
