import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { test } from "node:test";
import { initializeOrganizationStore } from "./organization-store.js";
import { createFounderPrincipal } from "./principal.js";

function createDatabase() {
  const db = new Database(":memory:");
  initializeOrganizationStore(db);
  return db;
}

test("resolves the founder principal default scope from persisted membership", () => {
  const db = createDatabase();
  const principal = createFounderPrincipal(db);
  assert.deepEqual(principal.actor, { type: "founder", id: "founder:local" });
  assert.deepEqual(principal.defaultScope, { organizationId: "founder", ventureId: "sandbox" });
  assert.ok(principal.sessionId.length > 0);
  db.close();
});

test("creates a distinct session identity for each authenticated connection", () => {
  const db = createDatabase();
  const first = createFounderPrincipal(db);
  const second = createFounderPrincipal(db);
  assert.notEqual(first.sessionId, second.sessionId);
  assert.equal(first.actor.id, second.actor.id);
  assert.deepEqual(first.defaultScope, second.defaultScope);
  db.close();
});

test("freezes principal, actor and default scope to prevent request-time mutation", () => {
  const db = createDatabase();
  const principal = createFounderPrincipal(db);
  assert.equal(Object.isFrozen(principal), true);
  assert.equal(Object.isFrozen(principal.actor), true);
  assert.equal(Object.isFrozen(principal.defaultScope), true);
  db.close();
});
