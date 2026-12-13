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
  status: WorkspaceTaskStatus;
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
    actorId: string;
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
  recordTaskStatusEvent(db, {
    taskId: id,
    workspaceId: input.workspaceId,
    actorId: input.actorId,
    fromStatus: null,
    toStatus: "queued",
    reason: "Personal task created by owner",
    occurredAt: now
  });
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
    status: String(row.status) as WorkspaceTaskStatus,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at)
  };
}


export type WorkspaceTaskStatus = "queued" | "completed" | "archived";

export function migrateTasksToStatusLifecycle(db: Database.Database): void {
  db.exec(`
    CREATE TABLE tasks_status_migrated (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id),
      organization_id TEXT,
      venture_id TEXT,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK(status IN ('queued','completed')),
      idempotency_key TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      CHECK (
        (organization_id IS NULL AND venture_id IS NULL)
        OR (organization_id IS NOT NULL AND venture_id IS NOT NULL)
      ),
      FOREIGN KEY(organization_id, venture_id) REFERENCES ventures(organization_id, id)
    );
    INSERT INTO tasks_status_migrated
      (id, workspace_id, organization_id, venture_id, title, description, status, idempotency_key, created_at, updated_at)
    SELECT id, workspace_id, organization_id, venture_id, title, description, status, idempotency_key, created_at, updated_at
    FROM tasks;
  `);
  const violations = db.pragma("foreign_key_check(tasks_status_migrated)") as unknown[];
  if (violations.length > 0) {
    throw new Error("Existing tasks contain an invalid workspace or organization/venture reference.");
  }
  db.exec(`
    DROP TABLE tasks;
    ALTER TABLE tasks_status_migrated RENAME TO tasks;
    CREATE UNIQUE INDEX tasks_legacy_idempotency_idx
      ON tasks(organization_id, venture_id, idempotency_key)
      WHERE organization_id IS NOT NULL;
    CREATE UNIQUE INDEX tasks_workspace_idempotency_idx
      ON tasks(workspace_id, idempotency_key)
      WHERE organization_id IS NULL;
    CREATE INDEX tasks_created_at_idx ON tasks(created_at DESC);
    CREATE INDEX tasks_workspace_created_at_idx ON tasks(workspace_id, created_at DESC);
    CREATE INDEX tasks_scope_created_at_idx ON tasks(organization_id, venture_id, created_at DESC);

    CREATE TABLE workspace_task_status_events (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL REFERENCES tasks(id),
      workspace_id TEXT NOT NULL REFERENCES workspaces(id),
      actor_id TEXT NOT NULL,
      from_status TEXT CHECK(from_status IS NULL OR from_status IN ('queued','completed')),
      to_status TEXT NOT NULL CHECK(to_status IN ('queued','completed')),
      reason TEXT NOT NULL,
      occurred_at TEXT NOT NULL,
      source TEXT NOT NULL CHECK(source IN ('runtime','migration_backfill'))
    );
    CREATE INDEX workspace_task_status_events_task_idx
      ON workspace_task_status_events(task_id, occurred_at DESC);
    CREATE INDEX workspace_task_status_events_workspace_idx
      ON workspace_task_status_events(workspace_id, occurred_at DESC);
    CREATE TRIGGER workspace_task_status_events_no_update
      BEFORE UPDATE ON workspace_task_status_events
      BEGIN SELECT RAISE(ABORT, 'task status history is append-only'); END;
    CREATE TRIGGER workspace_task_status_events_no_delete
      BEFORE DELETE ON workspace_task_status_events
      BEGIN SELECT RAISE(ABORT, 'task status history is append-only'); END;

    INSERT INTO workspace_task_status_events
      (id, task_id, workspace_id, actor_id, from_status, to_status, reason, occurred_at, source)
    SELECT lower(hex(randomblob(16))), id, workspace_id, 'system:migration', NULL, status,
      'Task status snapshot during workspace task lifecycle migration',
      created_at, 'migration_backfill'
    FROM tasks;
  `);
}

export function recordTaskStatusEvent(
  db: Database.Database,
  input: {
    taskId: string;
    workspaceId: string;
    actorId: string;
    fromStatus: WorkspaceTaskStatus | null;
    toStatus: WorkspaceTaskStatus;
    reason: string;
    occurredAt: string;
  }
): void {
  db.prepare(`
    INSERT INTO workspace_task_status_events
      (id, task_id, workspace_id, actor_id, from_status, to_status, reason, occurred_at, source)
    VALUES(?,?,?,?,?,?,?,?,'runtime')
  `).run(
    randomUUID(),
    input.taskId,
    input.workspaceId,
    input.actorId,
    input.fromStatus,
    input.toStatus,
    input.reason,
    input.occurredAt
  );
}

export function setWorkspaceTaskStatus(
  db: Database.Database,
  input: {
    workspaceId: string;
    taskId: string;
    status: WorkspaceTaskStatus;
    actorId: string;
  },
  now = new Date().toISOString()
): { task: WorkspaceTaskRecord; changed: boolean } {
  const existing = db.prepare(`
    SELECT * FROM tasks
    WHERE id=? AND workspace_id=? AND organization_id IS NULL
  `).get(input.taskId, input.workspaceId) as Record<string, unknown> | undefined;
  if (!existing) throw new Error("TASK_NOT_FOUND");
  const currentStatus = String(existing.status) as WorkspaceTaskStatus;
  const restoredStatus = currentStatus === "archived" && input.status === "queued"
    ? (db.prepare(`
        SELECT to_status FROM workspace_task_status_events
        WHERE task_id=? AND to_status IN ('queued','completed')
        ORDER BY rowid DESC LIMIT 1
      `).get(input.taskId) as { to_status: WorkspaceTaskStatus } | undefined)?.to_status ?? "queued"
    : input.status;
  if (currentStatus === restoredStatus) {
    return { task: mapWorkspaceTask(existing), changed: false };
  }
  db.prepare(`
    UPDATE tasks SET status=?, updated_at=?
    WHERE id=? AND workspace_id=? AND organization_id IS NULL AND status=?
  `).run(restoredStatus, now, input.taskId, input.workspaceId, currentStatus);
  recordTaskStatusEvent(db, {
    taskId: input.taskId,
    workspaceId: input.workspaceId,
    actorId: input.actorId,
    fromStatus: currentStatus,
    toStatus: restoredStatus,
    reason: restoredStatus === "completed"
      ? currentStatus === "archived" ? "Personal task restored to completed by owner" : "Personal task completed by owner"
      : restoredStatus === "archived"
        ? "Personal task archived by owner"
        : currentStatus === "archived"
          ? "Personal task restored by owner"
          : "Personal task reopened by owner",
    occurredAt: now
  });
  const updated = db.prepare("SELECT * FROM tasks WHERE id=?").get(input.taskId) as Record<string, unknown>;
  return { task: mapWorkspaceTask(updated), changed: true };
}


export function migrateTasksToArchiveLifecycle(db: Database.Database): void {
  db.exec(`
    CREATE TABLE tasks_archive_migrated (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id),
      organization_id TEXT,
      venture_id TEXT,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK(status IN ('queued','completed','archived')),
      idempotency_key TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      CHECK (
        (organization_id IS NULL AND venture_id IS NULL)
        OR (organization_id IS NOT NULL AND venture_id IS NOT NULL)
      ),
      FOREIGN KEY(organization_id, venture_id) REFERENCES ventures(organization_id, id)
    );
    INSERT INTO tasks_archive_migrated
      (id, workspace_id, organization_id, venture_id, title, description, status, idempotency_key, created_at, updated_at)
    SELECT id, workspace_id, organization_id, venture_id, title, description, status, idempotency_key, created_at, updated_at
    FROM tasks;

    CREATE TABLE workspace_task_status_events_migrated (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL REFERENCES tasks_archive_migrated(id),
      workspace_id TEXT NOT NULL REFERENCES workspaces(id),
      actor_id TEXT NOT NULL,
      from_status TEXT CHECK(from_status IS NULL OR from_status IN ('queued','completed','archived')),
      to_status TEXT NOT NULL CHECK(to_status IN ('queued','completed','archived')),
      reason TEXT NOT NULL,
      occurred_at TEXT NOT NULL,
      source TEXT NOT NULL CHECK(source IN ('runtime','migration_backfill'))
    );
    INSERT INTO workspace_task_status_events_migrated
      (id, task_id, workspace_id, actor_id, from_status, to_status, reason, occurred_at, source)
    SELECT id, task_id, workspace_id, actor_id, from_status, to_status, reason, occurred_at, source
    FROM workspace_task_status_events;

    CREATE TABLE workspace_task_edit_events_migrated (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL REFERENCES tasks_archive_migrated(id),
      workspace_id TEXT NOT NULL REFERENCES workspaces(id),
      actor_id TEXT NOT NULL,
      previous_title TEXT NOT NULL,
      previous_description TEXT NOT NULL,
      next_title TEXT NOT NULL,
      next_description TEXT NOT NULL,
      changed_at TEXT NOT NULL
    );
    INSERT INTO workspace_task_edit_events_migrated
      (id, task_id, workspace_id, actor_id, previous_title, previous_description, next_title, next_description, changed_at)
    SELECT id, task_id, workspace_id, actor_id, previous_title, previous_description, next_title, next_description, changed_at
    FROM workspace_task_edit_events;

    DROP TABLE workspace_task_edit_events;
    DROP TABLE workspace_task_status_events;
    DROP TABLE tasks;
    ALTER TABLE tasks_archive_migrated RENAME TO tasks;
    ALTER TABLE workspace_task_status_events_migrated RENAME TO workspace_task_status_events;
    ALTER TABLE workspace_task_edit_events_migrated RENAME TO workspace_task_edit_events;

    CREATE UNIQUE INDEX tasks_legacy_idempotency_idx
      ON tasks(organization_id, venture_id, idempotency_key)
      WHERE organization_id IS NOT NULL;
    CREATE UNIQUE INDEX tasks_workspace_idempotency_idx
      ON tasks(workspace_id, idempotency_key)
      WHERE organization_id IS NULL;
    CREATE INDEX tasks_created_at_idx ON tasks(created_at DESC);
    CREATE INDEX tasks_workspace_created_at_idx ON tasks(workspace_id, created_at DESC);
    CREATE INDEX tasks_scope_created_at_idx ON tasks(organization_id, venture_id, created_at DESC);
    CREATE INDEX workspace_task_status_events_task_idx
      ON workspace_task_status_events(task_id, occurred_at DESC);
    CREATE INDEX workspace_task_status_events_workspace_idx
      ON workspace_task_status_events(workspace_id, occurred_at DESC);
    CREATE TRIGGER workspace_task_status_events_no_update
      BEFORE UPDATE ON workspace_task_status_events
      BEGIN SELECT RAISE(ABORT, 'task status history is append-only'); END;
    CREATE TRIGGER workspace_task_status_events_no_delete
      BEFORE DELETE ON workspace_task_status_events
      BEGIN SELECT RAISE(ABORT, 'task status history is append-only'); END;
    CREATE INDEX workspace_task_edit_events_task_idx
      ON workspace_task_edit_events(task_id, changed_at DESC);
    CREATE TRIGGER workspace_task_edit_events_no_update
      BEFORE UPDATE ON workspace_task_edit_events
      BEGIN SELECT RAISE(ABORT, 'task edit history is append-only'); END;
    CREATE TRIGGER workspace_task_edit_events_no_delete
      BEFORE DELETE ON workspace_task_edit_events
      BEGIN SELECT RAISE(ABORT, 'task edit history is append-only'); END;
  `);
  const violations = db.pragma("foreign_key_check") as unknown[];
  if (violations.length > 0) {
    throw new Error("Task archive migration produced an invalid workspace, task or history reference.");
  }
}

export function initializeWorkspaceTaskEditHistory(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS workspace_task_edit_events (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL REFERENCES tasks(id),
      workspace_id TEXT NOT NULL REFERENCES workspaces(id),
      actor_id TEXT NOT NULL,
      previous_title TEXT NOT NULL,
      previous_description TEXT NOT NULL,
      next_title TEXT NOT NULL,
      next_description TEXT NOT NULL,
      changed_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS workspace_task_edit_events_task_idx
      ON workspace_task_edit_events(task_id, changed_at DESC);
    CREATE TRIGGER IF NOT EXISTS workspace_task_edit_events_no_update
      BEFORE UPDATE ON workspace_task_edit_events
      BEGIN SELECT RAISE(ABORT, 'task edit history is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS workspace_task_edit_events_no_delete
      BEFORE DELETE ON workspace_task_edit_events
      BEGIN SELECT RAISE(ABORT, 'task edit history is append-only'); END;
  `);
}

export function updateWorkspaceTask(
  db: Database.Database,
  input: {
    workspaceId: string;
    taskId: string;
    title: string;
    description: string;
    actorId: string;
  },
  now = new Date().toISOString()
): { task: WorkspaceTaskRecord; changed: boolean } {
  const existing = db.prepare(`
    SELECT * FROM tasks
    WHERE id=? AND workspace_id=? AND organization_id IS NULL
  `).get(input.taskId, input.workspaceId) as Record<string, unknown> | undefined;
  if (!existing) throw new Error("TASK_NOT_FOUND");
  if (String(existing.title) === input.title && String(existing.description) === input.description) {
    return { task: mapWorkspaceTask(existing), changed: false };
  }
  db.prepare(`
    UPDATE tasks SET title=?, description=?, updated_at=?
    WHERE id=? AND workspace_id=? AND organization_id IS NULL
  `).run(input.title, input.description, now, input.taskId, input.workspaceId);
  db.prepare(`
    INSERT INTO workspace_task_edit_events
      (id, task_id, workspace_id, actor_id, previous_title, previous_description, next_title, next_description, changed_at)
    VALUES(?,?,?,?,?,?,?,?,?)
  `).run(
    randomUUID(),
    input.taskId,
    input.workspaceId,
    input.actorId,
    String(existing.title),
    String(existing.description),
    input.title,
    input.description,
    now
  );
  const updated = db.prepare("SELECT * FROM tasks WHERE id=?").get(input.taskId) as Record<string, unknown>;
  return { task: mapWorkspaceTask(updated), changed: true };
}
