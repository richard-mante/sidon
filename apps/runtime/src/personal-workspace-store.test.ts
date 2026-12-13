import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { openRuntimeDatabase } from "./database.js";
import { createPersonalWorkspace, WorkspaceMembershipRegistryError } from "./workspace-membership-registry.js";
import { listAccessibleWorkspaces } from "./workspace-registry-store.js";

function withDatabase(run: (db: ReturnType<typeof openRuntimeDatabase>) => void) {
  const directory = mkdtempSync(join(tmpdir(), "sidon-personal-workspace-"));
  const db = openRuntimeDatabase(join(directory, "runtime.sqlite"));
  try {
    run(db);
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
}

test("founder can create exactly one personal workspace and discover it", () => {
  withDatabase(db => {
    const actor = { type: "founder" as const, id: "founder:local" };
    const first = createPersonalWorkspace(db, actor, "Founder Personal Space");
    const second = createPersonalWorkspace(db, actor, "A different name");

    assert.equal(first.id, second.id);
    assert.equal(second.name, "Founder Personal Space");
    assert.equal(second.kind, "personal");
    assert.equal(second.organizationId, null);
    assert.equal(second.role, "owner");
    assert.equal(
      listAccessibleWorkspaces(db, actor.id).find(workspace => workspace.id === first.id)?.role,
      "owner"
    );
    assert.equal(
      (db.prepare("SELECT COUNT(*) AS count FROM personal_workspace_owners WHERE actor_id=?")
        .get(actor.id) as { count: number }).count,
      1
    );
    assert.equal(
      (db.prepare("SELECT COUNT(*) AS count FROM workspace_membership_events WHERE workspace_id=? AND actor_id=? AND event_type='granted'")
        .get(first.id, actor.id) as { count: number }).count,
      1
    );
  });
});

test("active human identity can create a personal workspace idempotently", () => {
  withDatabase(db => {
    const actor = { type: "human" as const, id: "human:personal-owner" };
    const now = new Date().toISOString();
    db.prepare("INSERT INTO human_identities(id,display_name,email,created_by,created_at) VALUES(?,?,?,?,?)")
      .run(actor.id, "Personal Owner", "personal-owner@example.test", "founder:local", now);
    db.prepare("INSERT INTO identity_status_events(id,identity_id,status,actor_id,reason,occurred_at) VALUES(?,?,?,?,?,?)")
      .run("personal-owner-active", actor.id, "active", "founder:local", "Test identity", now);

    const workspace = createPersonalWorkspace(db, actor, "My Private Space");
    assert.equal(workspace.createdBy, actor.id);
    assert.equal(
      listAccessibleWorkspaces(db, actor.id).some(item => item.id === workspace.id && item.kind === "personal"),
      true
    );
    assert.equal(createPersonalWorkspace(db, actor, "Ignored Rename").id, workspace.id);
  });
});

test("suspended or unknown identities cannot create personal workspaces", () => {
  withDatabase(db => {
    const now = new Date().toISOString();
    db.prepare("INSERT INTO human_identities(id,display_name,email,created_by,created_at) VALUES(?,?,?,?,?)")
      .run("human:suspended-personal", "Suspended", "suspended-personal@example.test", "founder:local", now);
    db.prepare("INSERT INTO identity_status_events(id,identity_id,status,actor_id,reason,occurred_at) VALUES(?,?,?,?,?,?)")
      .run("suspended-personal-status", "human:suspended-personal", "suspended", "founder:local", "Suspended fixture", now);

    assert.throws(
      () => createPersonalWorkspace(db, { type: "human", id: "human:suspended-personal" }, "Suspended Space"),
      (error: unknown) => error instanceof WorkspaceMembershipRegistryError && error.code === "IDENTITY_NOT_ACTIVE"
    );
    assert.throws(
      () => createPersonalWorkspace(db, { type: "human", id: "human:missing" }, "Unknown Space"),
      (error: unknown) => error instanceof WorkspaceMembershipRegistryError && error.code === "IDENTITY_NOT_ACTIVE"
    );
  });
});
