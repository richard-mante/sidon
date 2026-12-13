import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { openRuntimeDatabase } from "./database.js";
import { createPersonalWorkspace } from "./workspace-membership-registry.js";
import { createWorkspaceTask, listWorkspaceTasks } from "./task-store.js";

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
      idempotencyKey: "8d75b8e6-63db-4b0d-9ad5-89b1a1e18d9a"
    };
    const first = db.transaction(() => createWorkspaceTask(db, input))();
    const replay = db.transaction(() => createWorkspaceTask(db, input))();

    assert.equal(first.replayed, false);
    assert.equal(replay.replayed, true);
    assert.equal(replay.task.id, first.task.id);
    assert.equal(replay.task.workspaceId, workspace.id);
    assert.equal(listWorkspaceTasks(db, workspace.id).length, 1);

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
