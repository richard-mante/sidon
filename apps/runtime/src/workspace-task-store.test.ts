import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { openRuntimeDatabase } from "./database.js";
import { createPersonalWorkspace } from "./workspace-membership-registry.js";
import { createWorkspaceTask, listWorkspaceTasks, migrateTasksToWorkspaceContext, migrateTasksToArchiveLifecycle, setWorkspaceTaskStatus, updateWorkspaceTask } from "./task-store.js";

test("personal workspace tasks are stored against the workspace and idempotent", () => {
  const directory = mkdtempSync(join(tmpdir(), "sidon-workspace-tasks-"));
  const db = openRuntimeDatabase(join(directory, "runtime.sqlite"));
  try {
    const workspace = createPersonalWorkspace(
      db,
      { type: "founder", id: "founder:local" },
      "Task Test Space"
    );
    const input = {
      workspaceId: workspace.id,
      title: "Prepare weekly plan",
      description: "Review priorities and schedule the week.",
      idempotencyKey: "8d75b8e6-63db-4b0d-9ad5-89b1a1e18d9a",
      actorId: "founder:local"
    };
    const first = db.transaction(() => createWorkspaceTask(db, input))();
    const replay = db.transaction(() => createWorkspaceTask(db, input))();

    assert.equal(first.replayed, false);
    assert.equal(replay.replayed, true);
    assert.equal(replay.task.id, first.task.id);
    assert.equal(replay.task.workspaceId, workspace.id);
    assert.equal(listWorkspaceTasks(db, workspace.id).length, 1);
    assert.equal(first.task.status, "queued");
    const completed = db.transaction(() => setWorkspaceTaskStatus(db, {
      workspaceId: workspace.id,
      taskId: first.task.id,
      status: "completed",
      actorId: "founder:local"
    }))();
    assert.equal(completed.changed, true);
    assert.equal(completed.task.status, "completed");
    const reopened = db.transaction(() => setWorkspaceTaskStatus(db, {
      workspaceId: workspace.id,
      taskId: first.task.id,
      status: "queued",
      actorId: "founder:local"
    }))();
    assert.equal(reopened.changed, true);
    assert.equal(reopened.task.status, "queued");
    const completedAgain = db.transaction(() => setWorkspaceTaskStatus(db, {
      workspaceId: workspace.id,
      taskId: first.task.id,
      status: "completed",
      actorId: "founder:local"
    }))();
    assert.equal(completedAgain.task.status, "completed");
    const archived = db.transaction(() => setWorkspaceTaskStatus(db, {
      workspaceId: workspace.id,
      taskId: first.task.id,
      status: "archived",
      actorId: "founder:local"
    }))();
    assert.equal(archived.task.status, "archived");
    const restored = db.transaction(() => setWorkspaceTaskStatus(db, {
      workspaceId: workspace.id,
      taskId: first.task.id,
      status: "queued",
      actorId: "founder:local"
    }))();
    assert.equal(restored.task.status, "completed");
    assert.equal(
      (db.prepare("SELECT COUNT(*) AS count FROM workspace_task_status_events WHERE task_id=?")
        .get(first.task.id) as { count: number }).count,
      6
    );
    const edited = db.transaction(() => updateWorkspaceTask(db, {
      workspaceId: workspace.id,
      taskId: first.task.id,
      title: "Plan the week",
      description: "Review priorities, schedule the week and assign focus blocks.",
      actorId: "founder:local"
    }))();
    assert.equal(edited.changed, true);
    assert.equal(edited.task.title, "Plan the week");
    const unchanged = db.transaction(() => updateWorkspaceTask(db, {
      workspaceId: workspace.id,
      taskId: first.task.id,
      title: "Plan the week",
      description: "Review priorities, schedule the week and assign focus blocks.",
      actorId: "founder:local"
    }))();
    assert.equal(unchanged.changed, false);
    assert.equal(
      (db.prepare("SELECT COUNT(*) AS count FROM workspace_task_edit_events WHERE task_id=?")
        .get(first.task.id) as { count: number }).count,
      1
    );
    const editEventId = (db.prepare("SELECT id FROM workspace_task_edit_events WHERE task_id=?")
      .get(first.task.id) as { id: string }).id;
    assert.throws(
      () => db.prepare("UPDATE workspace_task_edit_events SET next_title='tampered' WHERE id=?").run(editEventId),
      /append-only/
    );
    assert.throws(
      () => db.prepare("DELETE FROM workspace_task_edit_events WHERE id=?").run(editEventId),
      /append-only/
    );
    migrateTasksToArchiveLifecycle(db);
    assert.deepEqual(db.pragma("foreign_key_check"), []);
    assert.equal(
      (db.prepare("SELECT COUNT(*) AS count FROM workspace_task_status_events WHERE task_id=?")
        .get(first.task.id) as { count: number }).count,
      6
    );
    assert.equal(
      (db.prepare("SELECT COUNT(*) AS count FROM workspace_task_edit_events WHERE task_id=?")
        .get(first.task.id) as { count: number }).count,
      1
    );
    const eventId = (db.prepare("SELECT id FROM workspace_task_status_events WHERE task_id=? ORDER BY occurred_at DESC LIMIT 1")
      .get(first.task.id) as { id: string }).id;
    assert.throws(
      () => db.prepare("UPDATE workspace_task_status_events SET reason='tampered' WHERE id=?").run(eventId),
      /append-only/
    );
    assert.throws(
      () => db.prepare("DELETE FROM workspace_task_status_events WHERE id=?").run(eventId),
      /append-only/
    );

    const stored = db.prepare("SELECT workspace_id, organization_id, venture_id FROM tasks WHERE id=?")
      .get(first.task.id) as { workspace_id: string; organization_id: string | null; venture_id: string | null };
    assert.deepEqual(stored, {
      workspace_id: workspace.id,
      organization_id: null,
      venture_id: null
    });
    db.prepare(`
      INSERT INTO tasks
        (id, workspace_id, organization_id, venture_id, title, description, status, idempotency_key, created_at, updated_at)
      VALUES('legacy-task', 'founder', 'founder', 'sandbox', 'Legacy venture task', '', 'queued', 'legacy-task-key', ?, ?)
    `).run(new Date().toISOString(), new Date().toISOString());
    assert.equal(listWorkspaceTasks(db, workspace.id).length, 1);
    assert.throws(
      () => db.transaction(() => createWorkspaceTask(db, { ...input, title: "Different task" }))(),
      /IDEMPOTENCY_CONFLICT/
    );
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});


test("task workspace migration preserves legacy organisation and venture references", () => {
  const db = new Database(":memory:");
  try {
    db.pragma("foreign_keys = ON");
    db.exec(`
      CREATE TABLE workspaces(id TEXT PRIMARY KEY);
      CREATE TABLE ventures(
        organization_id TEXT NOT NULL,
        id TEXT NOT NULL,
        PRIMARY KEY(organization_id, id)
      );
      CREATE TABLE tasks(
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
      );
      INSERT INTO workspaces(id) VALUES('legacy-org');
      INSERT INTO ventures(organization_id,id) VALUES('legacy-org','legacy-venture');
      INSERT INTO tasks(id,organization_id,venture_id,title,description,status,idempotency_key,created_at,updated_at)
        VALUES('legacy-task','legacy-org','legacy-venture','Preserve me','','queued','legacy-key','2026-12-13T00:00:00.000Z','2026-12-13T00:00:00.000Z');
    `);

    migrateTasksToWorkspaceContext(db);
    const migrated = db.prepare("SELECT workspace_id, organization_id, venture_id, title FROM tasks WHERE id='legacy-task'")
      .get() as { workspace_id: string; organization_id: string; venture_id: string; title: string };
    assert.deepEqual(migrated, {
      workspace_id: "legacy-org",
      organization_id: "legacy-org",
      venture_id: "legacy-venture",
      title: "Preserve me"
    });
  } finally {
    db.close();
  }
});
