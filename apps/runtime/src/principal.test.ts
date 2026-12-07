import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { test } from "node:test";
import type { IdentityRecord } from "@sidon/contracts";
import { initializeOrganizationStore } from "./organization-store.js";
import { createRuntimePrincipal } from "./principal.js";

function createDatabase() {
  const db = new Database(":memory:");
  initializeOrganizationStore(db);
  return db;
}

function founderIdentity(): IdentityRecord {
  return {
    id: "founder:local",
    displayName: "Local Founder",
    email: "founder@sidon.test",
    actorType: "founder",
    status: "active",
    createdAt: "2026-12-05T00:00:00.000Z"
  };
}

test("resolves the founder principal default scope from persisted membership", () => {
  const db = createDatabase();
  const principal = createRuntimePrincipal(db, founderIdentity(), "session-founder");
  assert.deepEqual(principal.actor, { type: "founder", id: "founder:local" });
  assert.deepEqual(principal.defaultScope, { organizationId: "founder", ventureId: "sandbox" });
  assert.equal(principal.sessionId, "session-founder");
  db.close();
});

test("keeps separate authenticated sessions distinct for the same identity", () => {
  const db = createDatabase();
  const first = createRuntimePrincipal(db, founderIdentity(), "session-one");
  const second = createRuntimePrincipal(db, founderIdentity(), "session-two");
  assert.notEqual(first.sessionId, second.sessionId);
  assert.equal(first.actor.id, second.actor.id);
  assert.deepEqual(first.defaultScope, second.defaultScope);
  db.close();
});

test("freezes principal, actor, identity and default scope against request-time mutation", () => {
  const db = createDatabase();
  const principal = createRuntimePrincipal(db, founderIdentity(), "session-founder");
  assert.equal(Object.isFrozen(principal), true);
  assert.equal(Object.isFrozen(principal.actor), true);
  assert.equal(Object.isFrozen(principal.identity), true);
  assert.equal(Object.isFrozen(principal.defaultScope), true);
  db.close();
});
