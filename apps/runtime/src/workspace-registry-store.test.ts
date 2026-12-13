import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { openRuntimeDatabase } from "./database.js";
import { listAccessibleWorkspaces } from "./workspace-registry-store.js";
import { getWorkspaceMembership, listCurrentWorkspaceMemberships } from "./workspace-membership-registry.js";

test("workspace discovery returns only workspaces with active membership and role", () => {
  const directory = mkdtempSync(join(tmpdir(), "sidon-workspace-discovery-"));
  const db = openRuntimeDatabase(join(directory, "runtime.sqlite"));

  try {
    const founderWorkspaces = listAccessibleWorkspaces(db, "founder:local");
    assert.equal(founderWorkspaces.length, 1);
    assert.deepEqual(
      {
        id: founderWorkspaces[0]?.id,
        kind: founderWorkspaces[0]?.kind,
        organizationId: founderWorkspaces[0]?.organizationId,
        role: founderWorkspaces[0]?.role
      },
      { id: "founder", kind: "organization", organizationId: "founder", role: "owner" }
    );
    assert.deepEqual(listAccessibleWorkspaces(db, "human:without-membership"), []);
    assert.deepEqual(getWorkspaceMembership(db, "founder", "founder:local"), {
      workspaceId: "founder",
      actorId: "founder:local",
      role: "owner",
      status: "active",
      changedBy: "founder:local",
      reason: "Canonical membership backfilled from legacy organization and venture grants",
      occurredAt: founderWorkspaces[0]?.createdAt
    });
    assert.equal(listCurrentWorkspaceMemberships(db, "founder:local").length, 1);
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
