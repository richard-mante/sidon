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
