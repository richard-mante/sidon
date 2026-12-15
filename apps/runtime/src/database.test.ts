import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { openRuntimeDatabase } from "./database.js";
import { getWorkspaceRole } from "./workspace-authorization.js";

test("runtime database bootstrap applies private SQLite defaults and schema version", () => {
  const directory = mkdtempSync(join(tmpdir(), "sidon-runtime-db-"));
  const databasePath = join(directory, "runtime.sqlite");
  const db = openRuntimeDatabase(databasePath);

  try {
    assert.equal(db.pragma("journal_mode", { simple: true }), "wal");
    assert.equal(db.pragma("foreign_keys", { simple: true }), 1);
    assert.equal(db.pragma("user_version", { simple: true }), 26);
    assert.equal(statSync(databasePath).mode & 0o777, 0o600);
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test("runtime database migration is safe to run again on an existing database", () => {
  const directory = mkdtempSync(join(tmpdir(), "sidon-runtime-db-"));
  const databasePath = join(directory, "runtime.sqlite");

  try {
    const first = openRuntimeDatabase(databasePath);
    first.close();

    const second = openRuntimeDatabase(databasePath);
    try {
      assert.equal(second.pragma("user_version", { simple: true }), 26);
      assert.equal(second.pragma("foreign_keys", { simple: true }), 1);
      assert.equal(
        second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'agent_profiles'").get() !== undefined,
        true
      );
      assert.equal(second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'conversations'").get() !== undefined, true);
      assert.equal(second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'model_profiles'").get() !== undefined, true);
      const runColumns = new Set((second.pragma("table_info(agent_runs)") as Array<{ name: string }>).map(column => column.name));
      assert.equal(runColumns.has("task_type"), true);
      assert.equal(runColumns.has("model_profile_id"), true);
      assert.equal(runColumns.has("model_profile_version"), true);
      const runColumns = new Set((second.pragma("table_info(agent_runs)") as Array<{ name: string }>).map(column => column.name));
      assert.equal(runColumns.has("task_type"), true);
      assert.equal(runColumns.has("model_profile_id"), true);
      assert.equal(runColumns.has("model_profile_version"), true);
      assert.equal(second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'conversation_messages'").get() !== undefined, true);
      assert.equal(second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'knowledge_sources'").get() !== undefined, true);
      assert.equal(second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'knowledge_documents'").get() !== undefined, true);
      assert.equal(second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'knowledge_chunks'").get() !== undefined, true);
      assert.equal(second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'knowledge_entities'").get() !== undefined, true);
      assert.equal(second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'knowledge_claims'").get() !== undefined, true);
      assert.equal(second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'knowledge_evidence'").get() !== undefined, true);
      assert.equal(second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'knowledge_claim_reviews'").get() !== undefined, true);
      assert.equal(second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'agent_assignments'").get() !== undefined, true);
      assert.equal(second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'agent_assignment_events'").get() !== undefined, true);
      assert.equal(second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'agent_runs'").get() !== undefined, true);
      assert.equal(second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'agent_run_events'").get() !== undefined, true);
      assert.equal(second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'agent_run_leases'").get() !== undefined, true);
      assert.equal(second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'agent_run_lease_events'").get() !== undefined, true);
      assert.equal(second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'tool_action_authorizations'").get() !== undefined, true);
      assert.equal(second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'tool_action_authorization_events'").get() !== undefined, true);
      assert.equal(second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'tool_invocation_receipts'").get() !== undefined, true);
      assert.equal(second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'tool_invocation_receipt_events'").get() !== undefined, true);
      assert.equal(second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'projects'").get() !== undefined, true);
      assert.equal(second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'project_events'").get() !== undefined, true);
      assert.equal(second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'workspace_role_events'").get() !== undefined, true);
      assert.equal(second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'workspace_invitations'").get() !== undefined, true);
      assert.equal(second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'workspace_invitation_events'").get() !== undefined, true);
      assert.equal(second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'workspace_owner_transfers'").get() !== undefined, true);
      assert.equal(second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'workspace_owner_transfer_events'").get() !== undefined, true);
      assert.equal(second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'workspace_membership_events'").get() !== undefined, true);
      assert.equal(second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'personal_workspace_owners'").get() !== undefined, true);
      assert.equal(second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'tasks'").get() !== undefined, true);
      assert.equal(second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'workspace_task_status_events'").get() !== undefined, true);
      assert.equal(second.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'workspace_task_edit_events'").get() !== undefined, true);
      assert.equal(second.prepare("SELECT name FROM pragma_table_info('tasks') WHERE name='workspace_id'").get() !== undefined, true);
      assert.equal(getWorkspaceRole(second, "founder:local", "founder"), "owner");
      const workspace = second.prepare("SELECT id,kind,organization_id,name FROM workspaces WHERE organization_id='founder'").get() as {
        id: string; kind: string; organization_id: string; name: string;
      } | undefined;
      assert.deepEqual(workspace, {
        id: "founder",
        kind: "organization",
        organization_id: "founder",
        name: "Founder Workspace"
      });
      assert.equal((second.prepare("SELECT COUNT(*) AS count FROM workspaces").get() as { count: number }).count, 1);
      assert.equal((second.prepare("SELECT COUNT(*) AS count FROM workspace_membership_events WHERE workspace_id='founder' AND actor_id='founder:local' AND event_type='granted' AND role='owner'").get() as { count: number }).count, 1);
    } finally {
      second.close();
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("runtime refuses to open a database created by a newer schema version", () => {
  const directory = mkdtempSync(join(tmpdir(), "sidon-runtime-db-"));
  const databasePath = join(directory, "runtime.sqlite");
  const newerDatabase = new Database(databasePath);
  newerDatabase.pragma("user_version = 999");
  newerDatabase.close();

  try {
    assert.throws(
      () => openRuntimeDatabase(databasePath),
      /newer than this SIDON runtime supports/
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});


test("runtime upgrades an existing version-25 agent run table with model routing columns", () => {
  const directory = mkdtempSync(join(tmpdir(), "sidon-runtime-v25-"));
  const databasePath = join(directory, "runtime.sqlite");
  const legacy = new Database(databasePath);
  legacy.exec(`
    CREATE TABLE agent_runs (
      id TEXT PRIMARY KEY,
      assignment_id TEXT NOT NULL,
      organization_id TEXT NOT NULL,
      venture_id TEXT NOT NULL,
      project_id TEXT,
      attempt INTEGER NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      started_at TEXT,
      finished_at TEXT,
      version INTEGER NOT NULL,
      idempotency_key TEXT NOT NULL
    );
    PRAGMA user_version = 25;
  `);
  legacy.close();

  const db = openRuntimeDatabase(databasePath);
  try {
    assert.equal(db.pragma("user_version", { simple: true }), 26);
    const columns = new Set((db.pragma("table_info(agent_runs)") as Array<{ name: string }>).map(column => column.name));
    assert.equal(columns.has("task_type"), true);
    assert.equal(columns.has("model_profile_id"), true);
    assert.equal(columns.has("model_profile_version"), true);
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
