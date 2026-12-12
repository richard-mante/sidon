import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import { test } from "node:test";
import { initializeIdentityStore, bootstrapFounderIdentity, createHumanIdentity } from "./identity-store.js";
import { initializeOrganizationStore, assertScopeAccess, setScopeMembership } from "./organization-store.js";
import { initializeWorkspaceAuthorization, getWorkspaceRole } from "./workspace-authorization.js";
import {
  acceptWorkspaceInvitation,
  createWorkspaceInvitation,
  initializeWorkspaceInvitations,
  listWorkspaceInvitations,
  revokeWorkspaceInvitation,
  WorkspaceInvitationError
} from "./workspace-invitation-store.js";

function setup() {
  const db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  initializeOrganizationStore(db);
  initializeIdentityStore(db);
  initializeWorkspaceAuthorization(db);
  initializeWorkspaceInvitations(db);
  bootstrapFounderIdentity(db, {
    displayName: "Local Founder",
    email: "founder@sidon.test",
    password: "Founder-Password-2026"
  });
  const invitee = createHumanIdentity(db, {
    displayName: "Invited Member",
    email: "member@sidon.test",
    password: "Member-Password-2026",
    scope: { organizationId: "founder", ventureId: "sandbox" }
  }, { type: "founder", id: "founder:local" });
  return { db, invitee };
}

const input = {
  email: "MEMBER@SIDON.TEST",
  scope: { organizationId: "founder", ventureId: "sandbox" },
  role: "member" as const,
  expiresInHours: 24
};

test("invitation stores only a token digest and acceptance grants workspace membership and role", () => {
  const { db, invitee } = setup();
  try {
    const created = createWorkspaceInvitation(db, input, "founder:local");
    assert.equal(created.invitation.email, "member@sidon.test");
    assert.equal(created.invitation.status, "pending");
    const stored = db.prepare("SELECT token_digest FROM workspace_invitations WHERE id=?")
      .get(created.invitation.id) as { token_digest: string };
    assert.notEqual(stored.token_digest, created.invitationToken);
    assert.equal(stored.token_digest.length, 64);

    const accepted = acceptWorkspaceInvitation(db, created.invitationToken, invitee.id);
    assert.equal(accepted.status, "accepted");
    assert.equal(getWorkspaceRole(db, invitee.id, "founder"), "member");
    const roleGrant = db.prepare(`
      SELECT changed_by,reason FROM workspace_role_events
      WHERE actor_id=? AND organization_id=? ORDER BY sequence DESC LIMIT 1
    `).get(invitee.id, "founder") as { changed_by: string; reason: string };
    assert.equal(roleGrant.changed_by, invitee.id);
    assert.match(roleGrant.reason, /invited by founder:local/);
    assert.doesNotThrow(() => assertScopeAccess(db, invitee.id, { organizationId: "founder", ventureId: "sandbox" }));
    assert.equal(listWorkspaceInvitations(db, "founder")[0].status, "accepted");
    assert.throws(
      () => acceptWorkspaceInvitation(db, created.invitationToken, invitee.id),
      (error: unknown) => error instanceof WorkspaceInvitationError && error.code === "INVITATION_NOT_PENDING"
    );
  } finally {
    db.close();
  }
});

test("invitation can only be accepted by an active account with the invited email", () => {
  const { db, invitee } = setup();
  try {
    const other = createHumanIdentity(db, {
      displayName: "Other Account",
      email: "other@sidon.test",
      password: "Other-Password-2026",
      scope: { organizationId: "founder", ventureId: "sandbox" }
    }, { type: "founder", id: "founder:local" });
    const created = createWorkspaceInvitation(db, input, "founder:local");
    assert.throws(
      () => acceptWorkspaceInvitation(db, created.invitationToken, other.id),
      (error: unknown) => error instanceof WorkspaceInvitationError && error.code === "INVITATION_ACCOUNT_MISMATCH"
    );
    assert.equal(acceptWorkspaceInvitation(db, created.invitationToken, invitee.id).status, "accepted");
  } finally {
    db.close();
  }
});

test("invitation rejects unknown accounts, duplicate pending invitations and existing members", () => {
  const { db, invitee } = setup();
  try {
    assert.throws(
      () => createWorkspaceInvitation(db, { ...input, email: "unknown@sidon.test" }, "founder:local"),
      (error: unknown) => error instanceof WorkspaceInvitationError && error.code === "INVITATION_ACCOUNT_NOT_FOUND"
    );
    const created = createWorkspaceInvitation(db, input, "founder:local");
    assert.throws(
      () => createWorkspaceInvitation(db, input, "founder:local"),
      (error: unknown) => error instanceof WorkspaceInvitationError && error.code === "INVITATION_ALREADY_PENDING"
    );
    acceptWorkspaceInvitation(db, created.invitationToken, invitee.id);
    assert.throws(
      () => createWorkspaceInvitation(db, input, "founder:local"),
      (error: unknown) => error instanceof WorkspaceInvitationError && error.code === "INVITATION_ALREADY_MEMBER"
    );
  } finally {
    db.close();
  }
});

test("invitation rejects an account with venture-only workspace membership", () => {
  const { db, invitee } = setup();
  try {
    setScopeMembership(db, {
      actorId: invitee.id,
      organizationId: "founder",
      ventureId: "sandbox",
      state: "granted",
      reason: "Existing venture access"
    }, { type: "founder", id: "founder:local" });

    assert.throws(
      () => createWorkspaceInvitation(db, input, "founder:local"),
      (error: unknown) => error instanceof WorkspaceInvitationError && error.code === "INVITATION_ALREADY_MEMBER"
    );
  } finally {
    db.close();
  }
});

test("revoked and expired invitations cannot be accepted", () => {
  const { db, invitee } = setup();
  try {
    const revoked = createWorkspaceInvitation(db, input, "founder:local");
    revokeWorkspaceInvitation(db, revoked.invitation.id, "founder", "founder:local", "No longer needed");
    assert.equal(listWorkspaceInvitations(db, "founder")[0].status, "revoked");
    assert.throws(
      () => acceptWorkspaceInvitation(db, revoked.invitationToken, invitee.id),
      (error: unknown) => error instanceof WorkspaceInvitationError && error.code === "INVITATION_NOT_PENDING"
    );

    const expired = createWorkspaceInvitation(db, input, "founder:local", new Date("2026-01-01T00:00:00.000Z"));
    assert.equal(listWorkspaceInvitations(db, "founder", new Date("2026-01-03T00:00:00.000Z")).find(item => item.id === expired.invitation.id)?.status, "expired");
    assert.throws(
      () => acceptWorkspaceInvitation(db, expired.invitationToken, invitee.id, new Date("2026-01-03T00:00:00.000Z")),
      (error: unknown) => error instanceof WorkspaceInvitationError && error.code === "INVITATION_EXPIRED"
    );
  } finally {
    db.close();
  }
});

test("invitation and invitation event records are immutable", () => {
  const { db, invitee } = setup();
  try {
    const created = createWorkspaceInvitation(db, input, "founder:local");
    acceptWorkspaceInvitation(db, created.invitationToken, invitee.id);
    const event = db.prepare("SELECT id FROM workspace_invitation_events WHERE invitation_id=?").get(created.invitation.id) as { id: string };
    assert.throws(() => db.prepare("UPDATE workspace_invitations SET email='attacker@sidon.test' WHERE id=?").run(created.invitation.id));
    assert.throws(() => db.prepare("DELETE FROM workspace_invitations WHERE id=?").run(created.invitation.id));
    assert.throws(() => db.prepare("UPDATE workspace_invitation_events SET reason='tampered' WHERE id=?").run(event.id));
    assert.throws(() => db.prepare("DELETE FROM workspace_invitation_events WHERE id=?").run(event.id));
  } finally {
    db.close();
  }
});


test("invitation acceptance rechecks account status within the grant transaction", () => {
  const { db, invitee } = setup();
  try {
    const created = createWorkspaceInvitation(db, input, "founder:local");
    db.prepare(`
      INSERT INTO identity_status_events(id,identity_id,status,actor_id,reason,occurred_at)
      VALUES(?,?,'suspended','founder:local','Security suspension',?)
    `).run(randomUUID(), invitee.id, new Date().toISOString());

    assert.throws(
      () => acceptWorkspaceInvitation(db, created.invitationToken, invitee.id),
      (error: unknown) => error instanceof WorkspaceInvitationError && error.code === "INVITATION_ACCOUNT_MISMATCH"
    );
    assert.equal(getWorkspaceRole(db, invitee.id, "founder"), null);
    assert.equal(listWorkspaceInvitations(db, "founder")[0].status, "pending");
  } finally {
    db.close();
  }
});

test("invitation acceptance refuses membership granted after invitation creation", () => {
  const { db, invitee } = setup();
  try {
    const created = createWorkspaceInvitation(db, input, "founder:local");
    setScopeMembership(db, {
      actorId: invitee.id,
      organizationId: "founder",
      ventureId: "sandbox",
      state: "granted",
      reason: "Membership granted through another flow"
    }, { type: "founder", id: "founder:local" });

    assert.throws(
      () => acceptWorkspaceInvitation(db, created.invitationToken, invitee.id),
      (error: unknown) => error instanceof WorkspaceInvitationError && error.code === "INVITATION_ALREADY_MEMBER"
    );
    assert.equal(listWorkspaceInvitations(db, "founder")[0].status, "pending");
  } finally {
    db.close();
  }
});
