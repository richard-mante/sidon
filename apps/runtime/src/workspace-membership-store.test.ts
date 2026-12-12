import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { test } from "node:test";
import { bootstrapFounderIdentity, createHumanIdentity, initializeIdentityStore } from "./identity-store.js";
import { assertScopeAccess, initializeOrganizationStore, setScopeMembership, OrganizationStoreError } from "./organization-store.js";
import { getWorkspaceRole, initializeWorkspaceAuthorization, WorkspaceAuthorizationError } from "./workspace-authorization.js";
import { listWorkspaceMembers, removeWorkspaceMember } from "./workspace-membership-store.js";

function setup() {
  const db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  initializeOrganizationStore(db);
  initializeIdentityStore(db);
  initializeWorkspaceAuthorization(db);
  bootstrapFounderIdentity(db, {
    displayName: "Local Founder",
    email: "founder@sidon.test",
    password: "Founder-Password-2026"
  });
  const identity = createHumanIdentity(db, {
    displayName: "Workspace Member",
    email: "member@sidon.test",
    password: "Member-Password-2026",
    scope: { organizationId: "founder", ventureId: "sandbox" }
  }, { type: "founder", id: "founder:local" });
  return { db, identity };
}

test("lists active workspace members with their effective roles", () => {
  const { db, identity } = setup();
  try {
    setScopeMembership(db, {
      actorId: identity.id,
      organizationId: "founder",
      state: "granted",
      reason: "Workspace membership"
    }, { type: "founder", id: "founder:local" });
    const members = listWorkspaceMembers(db, "founder");
    assert.equal(members.length, 2);
    assert.equal(members.find(member => member.actorId === identity.id)?.role, "member");
    assert.equal(members.find(member => member.actorId === "founder:local")?.role, "owner");
  } finally {
    db.close();
  }
});

test("removing a member revokes every active membership scope and role", () => {
  const { db, identity } = setup();
  try {
    setScopeMembership(db, {
      actorId: identity.id,
      organizationId: "founder",
      state: "granted",
      reason: "Organization membership"
    }, { type: "founder", id: "founder:local" });
    setScopeMembership(db, {
      actorId: identity.id,
      organizationId: "founder",
      ventureId: "sandbox",
      state: "granted",
      reason: "Venture membership"
    }, { type: "founder", id: "founder:local" });
    assert.doesNotThrow(() => assertScopeAccess(db, identity.id, { organizationId: "founder", ventureId: "sandbox" }));

    removeWorkspaceMember(db, identity.id, "founder", "founder:local", "Access ended");
    assert.equal(getWorkspaceRole(db, identity.id, "founder"), null);
    assert.throws(
      () => assertScopeAccess(db, identity.id, { organizationId: "founder", ventureId: "sandbox" }),
      (error: unknown) => error instanceof OrganizationStoreError && error.code === "SCOPE_FORBIDDEN"
    );
    assert.equal(listWorkspaceMembers(db, "founder").some(member => member.actorId === identity.id), false);
  } finally {
    db.close();
  }
});

test("re-granting membership after removal restores the default member role", () => {
  const { db, identity } = setup();
  try {
    setScopeMembership(db, {
      actorId: identity.id,
      organizationId: "founder",
      state: "granted",
      reason: "Initial membership"
    }, { type: "founder", id: "founder:local" });
    removeWorkspaceMember(db, identity.id, "founder", "founder:local", "Temporary removal");
    assert.equal(getWorkspaceRole(db, identity.id, "founder"), null);
    setScopeMembership(db, {
      actorId: identity.id,
      organizationId: "founder",
      state: "granted",
      reason: "Membership restored"
    }, { type: "founder", id: "founder:local" });
    assert.equal(getWorkspaceRole(db, identity.id, "founder"), "member");
    assert.doesNotThrow(() => assertScopeAccess(db, identity.id, { organizationId: "founder", ventureId: "sandbox" }));
  } finally {
    db.close();
  }
});

test("removing the final owner rolls back membership revocation", () => {
  const { db } = setup();
  try {
    assert.throws(
      () => removeWorkspaceMember(db, "founder:local", "founder", "founder:local", "Attempted owner removal"),
      (error: unknown) => error instanceof WorkspaceAuthorizationError && error.code === "LAST_WORKSPACE_OWNER"
    );
    assert.equal(getWorkspaceRole(db, "founder:local", "founder"), "owner");
    assert.doesNotThrow(() => assertScopeAccess(db, "founder:local", { organizationId: "founder", ventureId: "sandbox" }));
  } finally {
    db.close();
  }
});

test("cannot remove an account with no active workspace role", () => {
  const { db, identity } = setup();
  try {
    assert.throws(
      () => removeWorkspaceMember(db, identity.id, "founder", "founder:local", "No membership"),
      (error: unknown) => error instanceof Error && "code" in error && error.code === "WORKSPACE_MEMBER_NOT_FOUND"
    );
  } finally {
    db.close();
  }
});
