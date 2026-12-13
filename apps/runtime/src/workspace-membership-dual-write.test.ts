import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { openRuntimeDatabase } from "./database.js";
import { createOrganization, createWorkspaceWithVenture, setScopeMembership } from "./organization-store.js";
import { listAccessibleWorkspaces } from "./workspace-registry-store.js";
import { getWorkspaceMembership } from "./workspace-membership-registry.js";
import { recordWorkspaceRole } from "./workspace-authorization.js";

function withDatabase(run: (db: ReturnType<typeof openRuntimeDatabase>) => void) {
  const directory = mkdtempSync(join(tmpdir(), "sidon-canonical-membership-"));
  const db = openRuntimeDatabase(join(directory, "runtime.sqlite"));
  try {
    run(db);
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
}

test("new organization creation writes its workspace and owner membership atomically", () => {
  withDatabase(db => {
    const organization = createOrganization(
      db,
      { name: "Canonical Studio", slug: "canonical-studio" },
      { type: "founder", id: "founder:local" }
    );
    const workspace = listAccessibleWorkspaces(db, "founder:local")
      .find(item => item.organizationId === organization.id);
    assert.equal(workspace?.id, organization.id);
    assert.equal(workspace?.kind, "organization");
    assert.equal(workspace?.role, "owner");
    assert.equal(
      getWorkspaceMembership(db, organization.id, "founder:local")?.status,
      "active"
    );
  });
});

test("initial workspace and venture creation registers the organization workspace", () => {
  withDatabase(db => {
    const result = createWorkspaceWithVenture(
      db,
      {
        name: "Initial Workspace",
        slug: "initial-workspace",
        initialVenture: { name: "First Venture", slug: "first-venture" }
      },
      { type: "founder", id: "founder:local" }
    );
    const workspace = listAccessibleWorkspaces(db, "founder:local")
      .find(item => item.organizationId === result.organization.id);
    assert.equal(workspace?.id, result.organization.id);
    assert.equal(workspace?.role, "owner");
    assert.equal(
      getWorkspaceMembership(db, result.organization.id, "founder:local")?.status,
      "active"
    );
  });
});

test("scope membership grants and final revocations dual-write canonical workspace membership", () => {
  withDatabase(db => {
    const actorId = "agent:membership-fixture";
    const actor = { type: "founder" as const, id: "founder:local" };
    setScopeMembership(db, {
      actorId,
      organizationId: "founder",
      ventureId: "sandbox",
      state: "granted",
      reason: "Grant fixture"
    }, actor);

    assert.equal(
      getWorkspaceMembership(db, "founder", actorId)?.status,
      "active"
    );
    assert.equal(
      listAccessibleWorkspaces(db, actorId).find(item => item.id === "founder")?.role,
      "member"
    );

    setScopeMembership(db, {
      actorId,
      organizationId: "founder",
      ventureId: "sandbox",
      state: "revoked",
      reason: "Revoke fixture"
    }, actor);

    assert.equal(getWorkspaceMembership(db, "founder", actorId)?.status, "revoked");
    assert.deepEqual(listAccessibleWorkspaces(db, actorId), []);
  });
});

test("workspace role changes update the canonical membership role", () => {
  withDatabase(db => {
    const actorId = "agent:role-fixture";
    const actor = { type: "founder" as const, id: "founder:local" };
    setScopeMembership(db, {
      actorId,
      organizationId: "founder",
      ventureId: "sandbox",
      state: "granted",
      reason: "Initial membership"
    }, actor);
    recordWorkspaceRole(db, {
      actorId,
      organizationId: "founder",
      role: "manager",
      state: "granted",
      changedBy: actor.id,
      reason: "Promote fixture"
    });
    assert.equal(
      listAccessibleWorkspaces(db, actorId).find(item => item.id === "founder")?.role,
      "manager"
    );
  });
});
