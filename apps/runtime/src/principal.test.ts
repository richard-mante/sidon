import assert from "node:assert/strict";
import { test } from "node:test";
import type { IdentityRecord } from "@sidon/contracts";
import { createRuntimePrincipal } from "./principal.js";

function identity(): IdentityRecord {
  return {
    id: "human:without-workspace",
    displayName: "New Member",
    email: "member@sidon.test",
    actorType: "human",
    status: "active",
    createdAt: "2026-12-05T00:00:00.000Z"
  };
}

test("creates an authenticated principal without requiring workspace membership", () => {
  const principal = createRuntimePrincipal(identity(), "session-one");
  assert.deepEqual(principal.actor, { type: "human", id: "human:without-workspace" });
  assert.equal(principal.sessionId, "session-one");
  assert.equal("defaultScope" in principal, false);
});

test("keeps separate authenticated sessions distinct for the same identity", () => {
  const first = createRuntimePrincipal(identity(), "session-one");
  const second = createRuntimePrincipal(identity(), "session-two");
  assert.notEqual(first.sessionId, second.sessionId);
  assert.equal(first.actor.id, second.actor.id);
});

test("freezes principal, actor and identity against request-time mutation", () => {
  const principal = createRuntimePrincipal(identity(), "session-one");
  assert.equal(Object.isFrozen(principal), true);
  assert.equal(Object.isFrozen(principal.actor), true);
  assert.equal(Object.isFrozen(principal.identity), true);
});
