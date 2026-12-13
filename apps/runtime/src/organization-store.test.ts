import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { test } from "node:test";
import { initializeIdentityStore } from "./identity-store.js";
import { getWorkspaceRole, initializeWorkspaceAuthorization, recordWorkspaceRole } from "./workspace-authorization.js";
import { createOrganization, createVenture, createWorkspaceWithVenture, initializeOrganizationStore, assertScopeAccess, listAccessibleScopes, setScopeMembership, resolveDefaultScope, OrganizationStoreError } from "./organization-store.js";

const founder = { type: "founder" as const, id: "founder:local" };
function database() { const db = new Database(":memory:"); db.pragma("foreign_keys = ON"); initializeOrganizationStore(db); return db; }

test("bootstraps one founder organization, sandbox venture and owner scope", () => {
  const db = database();
  initializeOrganizationStore(db);
  assert.equal((db.prepare("SELECT COUNT(*) AS count FROM organizations").get() as { count: number }).count, 1);
  assert.equal((db.prepare("SELECT COUNT(*) AS count FROM ventures").get() as { count: number }).count, 1);
  assert.equal((db.prepare("SELECT COUNT(*) AS count FROM scope_membership_events").get() as { count: number }).count, 1);
  assert.deepEqual(resolveDefaultScope(db, founder.id), { organizationId: "founder", ventureId: "sandbox" });
  assert.deepEqual(listAccessibleScopes(db, founder.id), [{ organizationId: "founder", ventureId: "sandbox" }]);
  db.close();
});

test("creates isolated organizations and ventures with founder ownership", () => {
  const db = database();
  const organization = createOrganization(db, { name: "Studio Two", slug: "studio-two" }, founder);
  const venture = createVenture(db, { organizationId: organization.id, name: "Product Alpha", slug: "product-alpha" }, founder);
  assert.deepEqual(resolveDefaultScope(db, founder.id), { organizationId: "founder", ventureId: "sandbox" });
  assertScopeAccess(db, founder.id, { organizationId: organization.id, ventureId: venture.id });
  assert.ok(listAccessibleScopes(db, founder.id).some(scope => scope.ventureId === venture.id));
  db.close();
});

test("denies an actor without an organization or venture membership", () => {
  const db = database();
  assert.throws(() => assertScopeAccess(db, "agent:unassigned", { organizationId: "founder", ventureId: "sandbox" }), (error: unknown) => error instanceof OrganizationStoreError && error.code === "SCOPE_FORBIDDEN");
  db.close();
});

test("venture-specific revocation overrides an organization-wide membership", () => {
  const db = database();
  setScopeMembership(db, { actorId: "agent:restricted", organizationId: "founder", state: "granted", reason: "Test org grant" }, founder);
  setScopeMembership(db, { actorId: "agent:restricted", organizationId: "founder", ventureId: "sandbox", state: "revoked", reason: "Test venture restriction" }, founder);
  assert.throws(() => assertScopeAccess(db, "agent:restricted", { organizationId: "founder", ventureId: "sandbox" }), (error: unknown) => error instanceof OrganizationStoreError && error.code === "SCOPE_FORBIDDEN");
  db.close();
});

test("venture-specific grant can provide access without organization-wide membership", () => {
  const db = database();
  setScopeMembership(db, { actorId: "agent:limited", organizationId: "founder", ventureId: "sandbox", state: "granted", reason: "Test venture grant" }, founder);
  assertScopeAccess(db, "agent:limited", { organizationId: "founder", ventureId: "sandbox" });
  db.close();
});

test("membership history is append-only", () => {
  const db = database();
  const event = db.prepare("SELECT id FROM scope_membership_events LIMIT 1").get() as { id: string };
  assert.throws(() => db.prepare("DELETE FROM scope_membership_events WHERE id=?").run(event.id));
  db.close();
});

test("prevents revoking the local founder ownership membership", () => {
  const db = database();
  assert.throws(
    () => setScopeMembership(db, { actorId: founder.id, organizationId: "founder", state: "revoked", reason: "Attempted lockout" }, founder),
    (error: unknown) => error instanceof OrganizationStoreError && error.code === "FOUNDER_OWNERSHIP_REQUIRED"
  );
  assert.deepEqual(resolveDefaultScope(db, founder.id), { organizationId: "founder", ventureId: "sandbox" });
  db.close();
});

test("organization and venture records cannot be updated or deleted", () => {
  const db = database();
  assert.throws(() => db.prepare("UPDATE organizations SET name='Changed' WHERE id='founder'").run());
  assert.throws(() => db.prepare("DELETE FROM ventures WHERE id='sandbox'").run());
  db.close();
});

test("creates a workspace and its first venture in one transaction", () => {
  const db = database();
  const result = createWorkspaceWithVenture(db, {
    name: "Atomic Workspace",
    slug: "atomic-workspace",
    initialVenture: { name: "Initial Product", slug: "initial-product" }
  }, founder);
  assertScopeAccess(db, founder.id, { organizationId: result.organization.id, ventureId: result.venture.id });
  db.close();
});


test("allows an authenticated human identity to create its own first workspace", () => {
  const db = database();
  const human = { type: "human" as const, id: "human:new-member" };
  const result = createWorkspaceWithVenture(db, {
    name: "Personal Workspace",
    slug: "personal-workspace",
    initialVenture: { name: "First Project", slug: "first-project" }
  }, human);
  assert.equal(result.organization.createdBy, human.id);
  assert.equal(result.venture.createdBy, human.id);
  assert.deepEqual(resolveDefaultScope(db, human.id), {
    organizationId: result.organization.id,
    ventureId: result.venture.id
  });
  assertScopeAccess(db, human.id, {
    organizationId: result.organization.id,
    ventureId: result.venture.id
  });
  assert.throws(
    () => assertScopeAccess(db, human.id, { organizationId: "founder", ventureId: "sandbox" }),
    (error: unknown) => error instanceof OrganizationStoreError && error.code === "SCOPE_FORBIDDEN"
  );
  db.close();
});


test("refuses to grant scope membership to a suspended human identity", () => {
  const db = database();
  initializeIdentityStore(db);
  initializeWorkspaceAuthorization(db);
  const now = new Date().toISOString();
  db.prepare("INSERT INTO human_identities(id,display_name,email,created_by,created_at) VALUES(?,?,?,?,?)")
    .run("human:active-member", "Active Member", "active@example.test", founder.id, now);
  db.prepare("INSERT INTO identity_status_events(id,identity_id,status,actor_id,reason,occurred_at) VALUES(?,?,?,?,?,?)")
    .run("active-member-status", "human:active-member", "active", founder.id, "Active fixture", now);
  setScopeMembership(db, {
    actorId: "human:active-member",
    organizationId: "founder",
    state: "granted",
    reason: "Active identity receives membership"
  }, founder);
  assertScopeAccess(db, "human:active-member", { organizationId: "founder", ventureId: "sandbox" });
  recordWorkspaceRole(db, {
    actorId: "human:active-member",
    organizationId: "founder",
    role: "manager",
    state: "granted",
    changedBy: founder.id,
    reason: "Promote active fixture"
  });
  setScopeMembership(db, {
    actorId: "human:active-member",
    organizationId: "founder",
    state: "granted",
    reason: "Repeated membership grant must preserve role"
  }, founder);
  assert.equal(getWorkspaceRole(db, "human:active-member", "founder"), "manager");

  db.prepare("INSERT INTO human_identities(id,display_name,email,created_by,created_at) VALUES(?,?,?,?,?)")
    .run("human:suspended-member", "Suspended Member", "suspended@example.test", founder.id, now);
  db.prepare("INSERT INTO identity_status_events(id,identity_id,status,actor_id,reason,occurred_at) VALUES(?,?,?,?,?,?)")
    .run("suspended-member-status", "human:suspended-member", "suspended", founder.id, "Suspension fixture", now);

  assert.throws(
    () => setScopeMembership(db, {
      actorId: "human:suspended-member",
      organizationId: "founder",
      state: "granted",
      reason: "Must not restore access"
    }, founder),
    (error: unknown) => error instanceof OrganizationStoreError && error.code === "IDENTITY_NOT_ACTIVE"
  );
  assert.throws(
    () => assertScopeAccess(db, "human:suspended-member", { organizationId: "founder", ventureId: "sandbox" }),
    (error: unknown) => error instanceof OrganizationStoreError && error.code === "SCOPE_FORBIDDEN"
  );
  assert.equal(
    (db.prepare("SELECT COUNT(*) AS count FROM workspace_role_events WHERE actor_id='human:suspended-member'")
      .get() as { count: number }).count,
    0
  );
  db.close();
});
