import assert from "node:assert/strict";
import { test } from "node:test";
import { createFounderPrincipal } from "./principal.js";

test("creates a host-derived founder principal with the Phase 0 default scope", () => {
  const principal = createFounderPrincipal();
  assert.deepEqual(principal.actor, { type: "founder", id: "founder:local" });
  assert.deepEqual(principal.scope, { organizationId: "founder", ventureId: "sandbox" });
  assert.ok(principal.sessionId.length > 0);
});

test("creates a distinct session identity for each authenticated connection", () => {
  const first = createFounderPrincipal();
  const second = createFounderPrincipal();
  assert.notEqual(first.sessionId, second.sessionId);
  assert.equal(first.actor.id, second.actor.id);
  assert.deepEqual(first.scope, second.scope);
});

test("freezes principal, actor and scope to prevent request-time mutation", () => {
  const principal = createFounderPrincipal();
  assert.equal(Object.isFrozen(principal), true);
  assert.equal(Object.isFrozen(principal.actor), true);
  assert.equal(Object.isFrozen(principal.scope), true);
});
