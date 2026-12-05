import assert from "node:assert/strict";
import Database from "better-sqlite3";
import test from "node:test";
import { initializeOrganizationStore } from "./organization-store.js";
import {
  authenticateIdentity,
  bootstrapFounderIdentity,
  createHumanIdentity,
  identityBootstrapRequired,
  initializeIdentityStore,
  listHumanIdentities,
  resolveAuthenticatedSession,
  revokeAuthenticatedSession,
  IdentityStoreError
} from "./identity-store.js";

function setup() {
  const db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  initializeOrganizationStore(db);
  initializeIdentityStore(db);
  return db;
}

const founderInput = {
  displayName: "Local Founder",
  email: "Founder@sidon.local",
  password: "Correct-Horse-Battery-92"
};

test("bootstraps one founder identity and stores only a digest of the session token", () => {
  const db = setup();
  try {
    assert.equal(identityBootstrapRequired(db), true);
    const session = bootstrapFounderIdentity(db, founderInput);
    assert.equal(session.identity.id, "founder:local");
    assert.equal(session.identity.actorType, "founder");
    assert.equal(session.identity.email, "founder@sidon.local");
    assert.equal(identityBootstrapRequired(db), false);
    assert.equal(resolveAuthenticatedSession(db, session.sessionToken)?.identity.id, "founder:local");
    const stored = db.prepare("SELECT token_digest FROM auth_sessions WHERE id=?").get(session.sessionId) as { token_digest: string };
    assert.equal(stored.token_digest.includes(session.sessionToken), false);
    assert.throws(
      () => bootstrapFounderIdentity(db, founderInput),
      (error: unknown) => error instanceof IdentityStoreError && error.code === "BOOTSTRAP_ALREADY_COMPLETED"
    );
  } finally {
    db.close();
  }
});

test("authenticates normalized email and rejects invalid credentials", () => {
  const db = setup();
  try {
    bootstrapFounderIdentity(db, founderInput);
    const session = authenticateIdentity(db, {
      email: "FOUNDER@SIDON.LOCAL",
      password: founderInput.password
    });
    assert.equal(session.identity.id, "founder:local");
    assert.throws(
      () => authenticateIdentity(db, { email: founderInput.email, password: "Wrong-Password-Value" }),
      (error: unknown) => error instanceof IdentityStoreError && error.code === "INVALID_CREDENTIALS"
    );
  } finally {
    db.close();
  }
});

test("provisions distinct human identities without exposing password material", () => {
  const db = setup();
  try {
    bootstrapFounderIdentity(db, founderInput);
    const identity = createHumanIdentity(db, {
      displayName: "Independent Reviewer",
      email: "reviewer@sidon.local",
      password: "Reviewer-Password-2026",
      scope: { organizationId: "founder", ventureId: "sandbox" }
    }, { type: "founder", id: "founder:local" });
    assert.match(identity.id, /^human:/);
    assert.equal(identity.actorType, "human");
    assert.equal(identity.status, "active");
    const listed = listHumanIdentities(db, { type: "founder", id: "founder:local" });
    assert.equal(listed.length, 2);
    const listedIdentity = listed.find(item => item.id === identity.id)!;
    assert.equal("passwordDigest" in listedIdentity, false);
    assert.throws(
      () => createHumanIdentity(db, {
        displayName: "Unauthorized",
        email: "unauthorized@sidon.local",
        password: "Unauthorized-Password-2026",
        scope: { organizationId: "founder", ventureId: "sandbox" }
      }, { type: "human", id: identity.id }),
      (error: unknown) => error instanceof IdentityStoreError && error.code === "IDENTITY_ADMIN_UNAUTHORIZED"
    );
  } finally {
    db.close();
  }
});

test("revoked sessions cannot be resolved again", () => {
  const db = setup();
  try {
    const session = bootstrapFounderIdentity(db, founderInput);
    assert.ok(resolveAuthenticatedSession(db, session.sessionToken));
    revokeAuthenticatedSession(db, session.sessionId, session.identity.id);
    assert.equal(resolveAuthenticatedSession(db, session.sessionToken), null);
    assert.doesNotThrow(() => revokeAuthenticatedSession(db, session.sessionId, session.identity.id));
  } finally {
    db.close();
  }
});

test("rate limits repeated failed sign-in attempts per email", () => {
  const db = setup();
  try {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      assert.throws(
        () => authenticateIdentity(db, { email: "unknown@sidon.local", password: "Wrong-Password-2026" }),
        (error: unknown) => error instanceof IdentityStoreError && error.code === "INVALID_CREDENTIALS"
      );
    }
    assert.throws(
      () => authenticateIdentity(db, { email: "unknown@sidon.local", password: "Wrong-Password-2026" }),
      (error: unknown) => error instanceof IdentityStoreError && error.code === "LOGIN_RATE_LIMITED"
    );
  } finally {
    db.close();
  }
});
