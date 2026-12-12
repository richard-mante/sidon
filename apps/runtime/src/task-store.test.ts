import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { test } from "node:test";
import { createWorkspaceWithVenture, initializeOrganizationStore } from "./organization-store.js";
import { initializeTaskStore, migrateTaskIdempotencyScope } from "./task-store.js";

function createDatabase() {
  const db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  initializeOrganizationStore(db);
  return db;
}

test("creates task storage with a composite organization/venture foreign key", () => {
  const db = createDatabase();
  initializeTaskStore(db);
  const keys = db.pragma("foreign_key_list(tasks)") as Array<{ table: string; from: string; to: string }>;
  assert.ok(keys.some(key => key.table === "ventures" && key.from === "organization_id" && key.to === "organization_id"));
  assert.ok(keys.some(key => key.table === "ventures" && key.from === "venture_id" && key.to === "id"));
  db.close();
});

test("migrates legacy task storage without losing rows", () => {
  const db = createDatabase();
  db.exec("CREATE TABLE tasks (id TEXT PRIMARY KEY, organization_id TEXT NOT NULL, venture_id TEXT NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', status TEXT NOT NULL CHECK(status='queued'), idempotency_key TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)");
  db.prepare("INSERT INTO tasks VALUES(?,?,?,?,?,?,?,?,?)").run("task-1", "founder", "sandbox", "Existing task", "", "queued", "legacy-key", "2026-12-05T00:00:00.000Z", "2026-12-05T00:00:00.000Z");
  initializeTaskStore(db);
  const row = db.prepare("SELECT title FROM tasks WHERE id='task-1'").get() as { title: string };
  assert.equal(row.title, "Existing task");
  const keys = db.pragma("foreign_key_list(tasks)") as Array<{ table: string }>;
  assert.ok(keys.some(key => key.table === "ventures"));
  db.close();
});

test("rejects a task whose organization and venture do not match", () => {
  const db = createDatabase();
  initializeTaskStore(db);
  assert.throws(() => db.prepare("INSERT INTO tasks VALUES(?,?,?,?,?,?,?,?,?)").run("task-2", "founder", "missing-venture", "Invalid", "", "queued", "invalid-key", "2026-12-05T00:00:00.000Z", "2026-12-05T00:00:00.000Z"));
  db.close();
});

test("migrates global task idempotency keys to organization-and-venture scope", () => {
  const db = createDatabase();
  const secondWorkspace = createWorkspaceWithVenture(db, {
    name: "Second Workspace",
    slug: "second-workspace",
    initialVenture: { name: "Second Venture", slug: "second-venture" }
  }, { type: "founder", id: "founder:local" });
  db.exec(`
    CREATE TABLE tasks (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL,
      venture_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK(status='queued'),
      idempotency_key TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(organization_id, venture_id) REFERENCES ventures(organization_id, id)
    )
  `);
  db.prepare("INSERT INTO tasks VALUES(?,?,?,?,?,?,?,?,?)").run(
    "task-old", "founder", "sandbox", "Existing task", "", "queued", "shared-key",
    "2026-12-05T00:00:00.000Z", "2026-12-05T00:00:00.000Z"
  );

  migrateTaskIdempotencyScope(db);
  db.prepare("INSERT INTO tasks VALUES(?,?,?,?,?,?,?,?,?)").run(
    "task-new", secondWorkspace.organization.id, secondWorkspace.venture.id, "New workspace task", "", "queued", "shared-key",
    "2026-12-06T00:00:00.000Z", "2026-12-06T00:00:00.000Z"
  );
  assert.equal(Number((db.prepare("SELECT COUNT(*) AS count FROM tasks WHERE idempotency_key='shared-key'").get() as { count: number }).count), 2);
  assert.throws(() => db.prepare("INSERT INTO tasks VALUES(?,?,?,?,?,?,?,?,?)").run(
    "task-duplicate", "founder", "sandbox", "Duplicate", "", "queued", "shared-key",
    "2026-12-07T00:00:00.000Z", "2026-12-07T00:00:00.000Z"
  ));
  db.close();
});
