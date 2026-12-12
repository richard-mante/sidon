import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { test } from "node:test";
import { initializeIdentityStore, bootstrapFounderIdentity, createHumanIdentity, setHumanIdentityStatus } from "./identity-store.js";
import { initializeOrganizationStore, setScopeMembership } from "./organization-store.js";
import { initializeWorkspaceAuthorization, getWorkspaceRole, recordWorkspaceRole } from "./workspace-authorization.js";
import {
  acceptWorkspaceOwnerTransfer,
  cancelWorkspaceOwnerTransfer,
  createWorkspaceOwnerTransfer,
  initializeWorkspaceOwnerTransfers,
  listWorkspaceOwnerTransfers,
  WorkspaceOwnerTransferError
} from "./workspace-owner-transfer-store.js";

function setup() {
  const db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  initializeOrganizationStore(db);
  initializeIdentityStore(db);
  initializeWorkspaceAuthorization(db);
  initializeWorkspaceOwnerTransfers(db);
  bootstrapFounderIdentity(db, {
    displayName: "Local Founder",
    email: "founder@sidon.test",
    password: "Founder-Password-2026"
  });
  const target = createHumanIdentity(db, {
    displayName: "New Owner",
    email: "new-owner@sidon.test",
    password: "New-Owner-Password-2026",
    scope: { organizationId: "founder", ventureId: "sandbox" }
  }, { type: "founder", id: "founder:local" });
  return { db, target };
}

const input = {
  targetActorId: "",
  scope: { organizationId: "founder", ventureId: "sandbox" },
  expiresInHours: 72
};

test("ownership transfer requires recipient acceptance and changes both roles atomically", () => {
  const { db, target } = setup();
  try {
    const transfer = createWorkspaceOwnerTransfer(db, { ...input, targetActorId: target.id }, "founder:local");
    assert.equal(transfer.status, "pending");
    assert.equal(getWorkspaceRole(db, "founder:local", "founder"), "owner");
    assert.equal(getWorkspaceRole(db, target.id, "founder"), "member");
    assert.equal(listWorkspaceOwnerTransfers(db, "founder", target.id)[0].id, transfer.id);

    const accepted = acceptWorkspaceOwnerTransfer(db, transfer.id, target.id);
    assert.equal(accepted.status, "accepted");
    assert.equal(getWorkspaceRole(db, target.id, "founder"), "owner");
    assert.equal(getWorkspaceRole(db, "founder:local", "founder"), "administrator");
    const owners = db.prepare(`
      SELECT COUNT(*) AS count FROM (
        SELECT actor_id,role,event_type,
          ROW_NUMBER() OVER (PARTITION BY actor_id ORDER BY sequence DESC) AS position
        FROM workspace_role_events WHERE organization_id='founder'
      ) WHERE position=1 AND role='owner' AND event_type='granted'
    `).get() as { count: number };
    assert.equal(owners.count, 1);
    assert.throws(
      () => acceptWorkspaceOwnerTransfer(db, transfer.id, target.id),
      (error: unknown) => error instanceof WorkspaceOwnerTransferError && error.code === "OWNER_TRANSFER_NOT_PENDING"
    );
  } finally {
    db.close();
  }
});

test("a workspace owner can have only one pending transfer at a time", () => {
  const { db, target } = setup();
  try {
    const secondTarget = createHumanIdentity(db, {
      displayName: "Second Member",
      email: "second-member@sidon.test",
      password: "Second-Member-Password-2026",
      scope: { organizationId: "founder", ventureId: "sandbox" }
    }, { type: "founder", id: "founder:local" });
    createWorkspaceOwnerTransfer(db, { ...input, targetActorId: target.id }, "founder:local");
    assert.throws(
      () => createWorkspaceOwnerTransfer(db, { ...input, targetActorId: secondTarget.id }, "founder:local"),
      (error: unknown) => error instanceof WorkspaceOwnerTransferError && error.code === "OWNER_TRANSFER_ALREADY_PENDING"
    );
  } finally {
    db.close();
  }
});

test("an existing owner cannot be nominated as the recipient of an ownership transfer", () => {
  const { db, target } = setup();
  try {
    recordWorkspaceRole(db, {
      actorId: target.id,
      organizationId: "founder",
      role: "owner",
      state: "granted",
      changedBy: "founder:local",
      reason: "Test owner role"
    });
    assert.throws(
      () => createWorkspaceOwnerTransfer(db, { ...input, targetActorId: target.id }, "founder:local"),
      (error: unknown) => error instanceof WorkspaceOwnerTransferError && error.code === "OWNER_TRANSFER_TARGET_ALREADY_OWNER"
    );
  } finally {
    db.close();
  }
});

test("only the nominated active member can accept an ownership transfer", () => {
  const { db, target } = setup();
  try {
    const transfer = createWorkspaceOwnerTransfer(db, { ...input, targetActorId: target.id }, "founder:local");
    assert.throws(
      () => acceptWorkspaceOwnerTransfer(db, transfer.id, "founder:local"),
      (error: unknown) => error instanceof WorkspaceOwnerTransferError && error.code === "OWNER_TRANSFER_RECIPIENT_ONLY"
    );
    assert.equal(getWorkspaceRole(db, "founder:local", "founder"), "owner");
  } finally {
    db.close();
  }
});

test("recipient must still have active workspace membership when accepting", () => {
  const { db, target } = setup();
  try {
    const transfer = createWorkspaceOwnerTransfer(db, { ...input, targetActorId: target.id }, "founder:local");
    setScopeMembership(db, {
      actorId: target.id,
      organizationId: "founder",
      state: "revoked",
      reason: "Membership revoked before acceptance"
    }, { type: "founder", id: "founder:local" });
    setScopeMembership(db, {
      actorId: target.id,
      organizationId: "founder",
      ventureId: "sandbox",
      state: "revoked",
      reason: "Venture membership revoked before acceptance"
    }, { type: "founder", id: "founder:local" });
    assert.throws(
      () => acceptWorkspaceOwnerTransfer(db, transfer.id, target.id),
      (error: unknown) => error instanceof WorkspaceOwnerTransferError && error.code === "OWNER_TRANSFER_TARGET_NOT_MEMBER"
    );
    assert.equal(getWorkspaceRole(db, "founder:local", "founder"), "owner");
  } finally {
    db.close();
  }
});

test("ownership transfer can be cancelled by its initiating owner", () => {
  const { db, target } = setup();
  try {
    const transfer = createWorkspaceOwnerTransfer(db, { ...input, targetActorId: target.id }, "founder:local");
    cancelWorkspaceOwnerTransfer(db, transfer.id, "founder", "founder:local", "Changed our mind");
    assert.equal(listWorkspaceOwnerTransfers(db, "founder", target.id)[0].status, "cancelled");
    assert.throws(
      () => acceptWorkspaceOwnerTransfer(db, transfer.id, target.id),
      (error: unknown) => error instanceof WorkspaceOwnerTransferError && error.code === "OWNER_TRANSFER_NOT_PENDING"
    );
    assert.equal(getWorkspaceRole(db, "founder:local", "founder"), "owner");
  } finally {
    db.close();
  }
});

test("ownership transfer expires and cannot be accepted", () => {
  const { db, target } = setup();
  try {
    const createdAt = new Date("2026-01-01T00:00:00.000Z");
    const transfer = createWorkspaceOwnerTransfer(db, { ...input, targetActorId: target.id, expiresInHours: 1 }, "founder:local", createdAt);
    const expiredAt = new Date("2026-01-02T00:00:00.000Z");
    assert.equal(listWorkspaceOwnerTransfers(db, "founder", target.id, expiredAt)[0].status, "expired");
    assert.throws(
      () => acceptWorkspaceOwnerTransfer(db, transfer.id, target.id, expiredAt),
      (error: unknown) => error instanceof WorkspaceOwnerTransferError && error.code === "OWNER_TRANSFER_EXPIRED"
    );
  } finally {
    db.close();
  }
});

test("only an owner can initiate an ownership transfer and target must be a member", () => {
  const { db, target } = setup();
  try {
    assert.throws(
      () => createWorkspaceOwnerTransfer(db, { ...input, targetActorId: "unknown" }, target.id),
      (error: unknown) => error instanceof WorkspaceOwnerTransferError && error.code === "WORKSPACE_OWNER_REQUIRED"
    );
    assert.throws(
      () => createWorkspaceOwnerTransfer(db, { ...input, targetActorId: "unknown" }, "founder:local"),
      (error: unknown) => error instanceof WorkspaceOwnerTransferError && error.code === "OWNER_TRANSFER_TARGET_NOT_MEMBER"
    );
    assert.throws(
      () => createWorkspaceOwnerTransfer(db, { ...input, targetActorId: "founder:local" }, "founder:local"),
      (error: unknown) => error instanceof WorkspaceOwnerTransferError && error.code === "OWNER_TRANSFER_SELF_FORBIDDEN"
    );
  } finally {
    db.close();
  }
});

test("suspended recipient cannot accept an ownership transfer", () => {
  const { db, target } = setup();
  try {
    const transfer = createWorkspaceOwnerTransfer(db, { ...input, targetActorId: target.id }, "founder:local");
    setHumanIdentityStatus(db, {
      identityId: target.id,
      status: "suspended",
      reason: "Recipient suspended before acceptance"
    }, { type: "founder", id: "founder:local" });

    assert.throws(
      () => acceptWorkspaceOwnerTransfer(db, transfer.id, target.id),
      (error: unknown) => error instanceof WorkspaceOwnerTransferError && error.code === "OWNER_TRANSFER_ACCOUNT_INACTIVE"
    );
    assert.equal(getWorkspaceRole(db, "founder:local", "founder"), "owner");
    assert.equal(getWorkspaceRole(db, target.id, "founder"), "member");
    assert.equal(listWorkspaceOwnerTransfers(db, "founder", target.id)[0].status, "pending");
  } finally {
    db.close();
  }
});

test("suspending the initiating owner blocks a pending ownership transfer from being accepted", () => {
  const { db, target } = setup();
  try {
    const transfer = createWorkspaceOwnerTransfer(db, { ...input, targetActorId: target.id }, "founder:local");
    db.prepare("INSERT INTO identity_status_events(id,identity_id,status,actor_id,reason,occurred_at) VALUES(?,?,?,?,?,?)")
      .run("founder-suspended-fixture", "founder:local", "suspended", "founder:local", "Suspension fixture", new Date().toISOString());

    assert.throws(
      () => acceptWorkspaceOwnerTransfer(db, transfer.id, target.id),
      (error: unknown) => error instanceof WorkspaceOwnerTransferError && error.code === "OWNER_TRANSFER_ACCOUNT_INACTIVE"
    );
    assert.equal(getWorkspaceRole(db, "founder:local", "founder"), "owner");
    assert.equal(getWorkspaceRole(db, target.id, "founder"), "member");
  } finally {
    db.close();
  }
});

test("inactive initiating owner cannot create or cancel an ownership transfer", () => {
  const first = setup();
  try {
    first.db.prepare("INSERT INTO identity_status_events(id,identity_id,status,actor_id,reason,occurred_at) VALUES(?,?,?,?,?,?)")
      .run("founder-suspended-create", "founder:local", "suspended", "founder:local", "Suspension fixture", new Date().toISOString());
    assert.throws(
      () => createWorkspaceOwnerTransfer(first.db, { ...input, targetActorId: first.target.id }, "founder:local"),
      (error: unknown) => error instanceof WorkspaceOwnerTransferError && error.code === "OWNER_TRANSFER_ACCOUNT_INACTIVE"
    );
  } finally {
    first.db.close();
  }

  const second = setup();
  try {
    const transfer = createWorkspaceOwnerTransfer(second.db, { ...input, targetActorId: second.target.id }, "founder:local");
    second.db.prepare("INSERT INTO identity_status_events(id,identity_id,status,actor_id,reason,occurred_at) VALUES(?,?,?,?,?,?)")
      .run("founder-suspended-cancel", "founder:local", "suspended", "founder:local", "Suspension fixture", new Date().toISOString());
    assert.throws(
      () => cancelWorkspaceOwnerTransfer(second.db, transfer.id, "founder", "founder:local", "Cancel"),
      (error: unknown) => error instanceof WorkspaceOwnerTransferError && error.code === "OWNER_TRANSFER_ACCOUNT_INACTIVE"
    );
    assert.equal(listWorkspaceOwnerTransfers(second.db, "founder", second.target.id)[0].status, "pending");
  } finally {
    second.db.close();
  }
});
