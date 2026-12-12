import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { test } from "node:test";
import { createWorkspaceWithVenture, initializeOrganizationStore, setScopeMembership } from "./organization-store.js";
import {
  assertWorkspacePermission,
  getWorkspaceRole,
  initializeWorkspaceAuthorization,
  recordWorkspaceRole,
  WorkspaceAuthorizationError
} from "./workspace-authorization.js";

function database() {
  const db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  initializeOrganizationStore(db);
  return db;
}

test("migrates the founder and legacy active members into explicit roles", () => {
  const db = database();
  setScopeMembership(db, {
    actorId: "human:legacy",
    organizationId: "founder",
    ventureId: "sandbox",
    state: "granted",
    reason: "Legacy membership fixture"
  }, { type: "founder", id: "founder:local" });

  initializeWorkspaceAuthorization(db);
  assert.equal(getWorkspaceRole(db, "founder:local", "founder"), "owner");
  assert.equal(getWorkspaceRole(db, "human:legacy", "founder"), "member");
  assert.doesNotThrow(() => assertWorkspacePermission(db, "human:legacy", "founder", "task.create"));
  assert.throws(
    () => assertWorkspacePermission(db, "human:legacy", "founder", "agent.manage"),
    (error: unknown) => error instanceof WorkspaceAuthorizationError && error.code === "WORKSPACE_PERMISSION_DENIED"
  );
  db.close();
});

test("built-in roles apply least-privilege permissions", () => {
  const db = database();
  initializeWorkspaceAuthorization(db);
  recordWorkspaceRole(db, {
    actorId: "human:manager",
    organizationId: "founder",
    role: "manager",
    state: "granted",
    changedBy: "founder:local",
    reason: "Manager role fixture"
  });
  recordWorkspaceRole(db, {
    actorId: "human:administrator",
    organizationId: "founder",
    role: "administrator",
    state: "granted",
    changedBy: "founder:local",
    reason: "Administrator role fixture"
  });
  recordWorkspaceRole(db, {
    actorId: "human:guest",
    organizationId: "founder",
    role: "guest",
    state: "granted",
    changedBy: "founder:local",
    reason: "Guest role fixture"
  });

  assert.doesNotThrow(() => assertWorkspacePermission(db, "human:manager", "founder", "operation.create"));
  assert.doesNotThrow(() => assertWorkspacePermission(db, "human:manager", "founder", "knowledge.create"));
  assert.throws(() => assertWorkspacePermission(db, "human:manager", "founder", "venture.manage"), WorkspaceAuthorizationError);
  assert.throws(() => assertWorkspacePermission(db, "human:manager", "founder", "agent.manage"), WorkspaceAuthorizationError);
  assert.doesNotThrow(() => assertWorkspacePermission(db, "human:administrator", "founder", "agent.manage"));
  assert.doesNotThrow(() => assertWorkspacePermission(db, "human:administrator", "founder", "venture.manage"));
  assert.doesNotThrow(() => assertWorkspacePermission(db, "human:administrator", "founder", "workspace.members.manage"));
  assert.throws(() => assertWorkspacePermission(db, "human:administrator", "founder", "workspace.roles.assign"), WorkspaceAuthorizationError);
  assert.doesNotThrow(() => assertWorkspacePermission(db, "human:guest", "founder", "task.read"));
  assert.throws(() => assertWorkspacePermission(db, "human:guest", "founder", "task.create"), WorkspaceAuthorizationError);
  db.close();
});

test("role revocation removes permission and role history remains append-only", () => {
  const db = database();
  initializeWorkspaceAuthorization(db);
  recordWorkspaceRole(db, {
    actorId: "human:member",
    organizationId: "founder",
    role: "member",
    state: "granted",
    changedBy: "founder:local",
    reason: "Member fixture"
  });
  recordWorkspaceRole(db, {
    actorId: "human:member",
    organizationId: "founder",
    role: "member",
    state: "revoked",
    changedBy: "founder:local",
    reason: "Revocation fixture"
  });
  assert.equal(getWorkspaceRole(db, "human:member", "founder"), null);
  assert.throws(() => assertWorkspacePermission(db, "human:member", "founder", "task.read"), WorkspaceAuthorizationError);
  const event = db.prepare("SELECT id FROM workspace_role_events LIMIT 1").get() as { id: string };
  assert.throws(() => db.prepare("DELETE FROM workspace_role_events WHERE id=?").run(event.id));
  db.close();
});

test("cannot revoke the final active workspace owner", () => {
  const db = database();
  initializeWorkspaceAuthorization(db);
  assert.throws(
    () => recordWorkspaceRole(db, {
      actorId: "founder:local",
      organizationId: "founder",
      role: "owner",
      state: "revoked",
      changedBy: "founder:local",
      reason: "Last owner test"
    }),
    (error: unknown) => error instanceof WorkspaceAuthorizationError && error.code === "LAST_WORKSPACE_OWNER"
  );
  assert.throws(
    () => recordWorkspaceRole(db, {
      actorId: "founder:local",
      organizationId: "founder",
      role: "manager",
      state: "granted",
      changedBy: "founder:local",
      reason: "Attempted last-owner downgrade"
    }),
    (error: unknown) => error instanceof WorkspaceAuthorizationError && error.code === "LAST_WORKSPACE_OWNER"
  );
  db.close();
});

test("role records cannot grant access in a different workspace", () => {
  const db = database();
  initializeWorkspaceAuthorization(db);
  recordWorkspaceRole(db, {
    actorId: "human:outside",
    organizationId: "founder",
    role: "owner",
    state: "granted",
    changedBy: "founder:local",
    reason: "Foreign workspace role fixture"
  });
  assert.equal(getWorkspaceRole(db, "human:outside", "missing-workspace"), null);
  assert.throws(
    () => assertWorkspacePermission(db, "human:outside", "missing-workspace", "task.read"),
    WorkspaceAuthorizationError
  );
  db.close();
});

test("new personal workspace creator receives owner role in the same creation flow", () => {
  const db = database();
  initializeWorkspaceAuthorization(db);
  const creator = { type: "human" as const, id: "human:new-owner" };
  const workspace = createWorkspaceWithVenture(db, {
    name: "Personal Workspace",
    slug: "personal-workspace",
    initialVenture: { name: "First Project", slug: "first-project" }
  }, creator);
  assert.equal(getWorkspaceRole(db, creator.id, workspace.organization.id), "owner");
  assert.doesNotThrow(() => assertWorkspacePermission(db, creator.id, workspace.organization.id, "workspace.roles.assign"));
  db.close();
});
