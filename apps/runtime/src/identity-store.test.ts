import assert from "node:assert/strict";
import Database from "better-sqlite3";
import test from "node:test";
import { initializeOrganizationStore } from "./organization-store.js";
import {
  authenticateIdentity,
  bootstrapFounderIdentity,
  changeAuthenticatedIdentityPassword,
  createHumanIdentity,
  identityBootstrapRequired,
  initializeIdentityStore,
  listHumanIdentities,
  listAuthenticatedSessions,
  resolveAuthenticatedSession,
  revokeAuthenticatedSession,
  revokeOwnedAuthenticatedSession,
  setHumanIdentityStatus,
  resetHumanIdentityCredential,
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


test("suspending a human identity revokes every active session and reactivation does not restore them", () => {
  const db = setup();
  try {
    const founder = bootstrapFounderIdentity(db, founderInput);
    const actor = { type: "founder" as const, id: founder.identity.id };
    const identity = createHumanIdentity(db, {
      displayName: "Operations Reviewer",
      email: "ops-reviewer@sidon.local",
      password: "Reviewer-Password-2026",
      scope: { organizationId: "founder", ventureId: "sandbox" }
    }, actor);
    const first = authenticateIdentity(db, { email: identity.email, password: "Reviewer-Password-2026" });
    const second = authenticateIdentity(db, { email: identity.email, password: "Reviewer-Password-2026" });
    assert.ok(resolveAuthenticatedSession(db, first.sessionToken));
    assert.ok(resolveAuthenticatedSession(db, second.sessionToken));

    const suspended = setHumanIdentityStatus(db, {
      identityId: identity.id,
      status: "suspended",
      reason: "Access is no longer required"
    }, actor);
    assert.equal(suspended.status, "suspended");
    assert.equal(resolveAuthenticatedSession(db, first.sessionToken), null);
    assert.equal(resolveAuthenticatedSession(db, second.sessionToken), null);
    assert.throws(
      () => authenticateIdentity(db, { email: identity.email, password: "Reviewer-Password-2026" }),
      (error: unknown) => error instanceof IdentityStoreError && error.code === "INVALID_CREDENTIALS"
    );

    const reactivated = setHumanIdentityStatus(db, {
      identityId: identity.id,
      status: "active",
      reason: "Access approved again"
    }, actor);
    assert.equal(reactivated.status, "active");
    assert.equal(resolveAuthenticatedSession(db, first.sessionToken), null);
    const fresh = authenticateIdentity(db, { email: identity.email, password: "Reviewer-Password-2026" });
    assert.ok(resolveAuthenticatedSession(db, fresh.sessionToken));
  } finally {
    db.close();
  }
});

test("only the founder may suspend human identities and the founder account is protected", () => {
  const db = setup();
  try {
    const founder = bootstrapFounderIdentity(db, founderInput);
    const actor = { type: "founder" as const, id: founder.identity.id };
    const identity = createHumanIdentity(db, {
      displayName: "Reviewer",
      email: "reviewer2@sidon.local",
      password: "Reviewer-Password-2026",
      scope: { organizationId: "founder", ventureId: "sandbox" }
    }, actor);
    assert.throws(
      () => setHumanIdentityStatus(db, {
        identityId: identity.id,
        status: "suspended",
        reason: "Unauthorized attempt"
      }, { type: "human", id: identity.id }),
      (error: unknown) => error instanceof IdentityStoreError && error.code === "IDENTITY_ADMIN_UNAUTHORIZED"
    );
    assert.throws(
      () => setHumanIdentityStatus(db, {
        identityId: "founder:local",
        status: "suspended",
        reason: "Protect the founder account"
      }, actor),
      (error: unknown) => error instanceof IdentityStoreError && error.code === "FOUNDER_STATUS_PROTECTED"
    );
    assert.equal(resolveAuthenticatedSession(db, founder.sessionToken)?.identity.id, "founder:local");
  } finally {
    db.close();
  }
});


test("founder credential reset versions the password and revokes every active session", () => {
  const db = setup();
  try {
    const founder = bootstrapFounderIdentity(db, founderInput);
    const actor = { type: "founder" as const, id: founder.identity.id };
    const identity = createHumanIdentity(db, {
      displayName: "Credential Test",
      email: "credential-test@sidon.local",
      password: "Original-Password-2026",
      scope: { organizationId: "founder", ventureId: "sandbox" }
    }, actor);
    const first = authenticateIdentity(db, { email: identity.email, password: "Original-Password-2026" });
    const second = authenticateIdentity(db, { email: identity.email, password: "Original-Password-2026" });

    resetHumanIdentityCredential(db, {
      identityId: identity.id,
      newPassword: "Rotated-Password-2026",
      reason: "User reported a lost credential"
    }, actor);

    assert.equal(resolveAuthenticatedSession(db, first.sessionToken), null);
    assert.equal(resolveAuthenticatedSession(db, second.sessionToken), null);
    assert.throws(
      () => authenticateIdentity(db, { email: identity.email, password: "Original-Password-2026" }),
      (error: unknown) => error instanceof IdentityStoreError && error.code === "INVALID_CREDENTIALS"
    );
    const fresh = authenticateIdentity(db, { email: identity.email, password: "Rotated-Password-2026" });
    assert.ok(resolveAuthenticatedSession(db, fresh.sessionToken));
    const versions = db.prepare("SELECT version FROM identity_credential_events WHERE identity_id=? ORDER BY version").all(identity.id) as Array<{ version: number }>;
    assert.deepEqual(versions.map(item => item.version), [1, 2]);
    const currentCredential = db.prepare("SELECT version FROM identity_credentials WHERE identity_id=?").get(identity.id) as { version: number };
    assert.equal(currentCredential.version, 2);
    const eventColumns = (db.pragma("table_info(identity_credential_events)") as Array<{ name: string }>).map(column => column.name);
    assert.equal(eventColumns.includes("password_salt"), false);
    assert.equal(eventColumns.includes("password_digest"), false);
  } finally {
    db.close();
  }
});

test("credential reset is founder-only and cannot alter the founder credential", () => {
  const db = setup();
  try {
    const founder = bootstrapFounderIdentity(db, founderInput);
    const identity = createHumanIdentity(db, {
      displayName: "Credential Target",
      email: "credential-target@sidon.local",
      password: "Original-Password-2026",
      scope: { organizationId: "founder", ventureId: "sandbox" }
    }, { type: "founder", id: founder.identity.id });
    assert.throws(
      () => resetHumanIdentityCredential(db, {
        identityId: identity.id,
        newPassword: "Rotated-Password-2026",
        reason: "Unauthorized reset"
      }, { type: "human", id: identity.id }),
      (error: unknown) => error instanceof IdentityStoreError && error.code === "IDENTITY_ADMIN_UNAUTHORIZED"
    );
    assert.throws(
      () => resetHumanIdentityCredential(db, {
        identityId: "founder:local",
        newPassword: "Rotated-Password-2026",
        reason: "Founder recovery"
      }, { type: "founder", id: founder.identity.id }),
      (error: unknown) => error instanceof IdentityStoreError && error.code === "FOUNDER_CREDENTIAL_PROTECTED"
    );
    assert.ok(resolveAuthenticatedSession(db, founder.sessionToken));
    assert.doesNotThrow(() => authenticateIdentity(db, { email: founderInput.email, password: founderInput.password }));
  } finally {
    db.close();
  }
});


test("legacy identity password hashes migrate into immutable credential history and are removed from identity rows", () => {
  const db = new Database(":memory:");
  try {
    db.pragma("foreign_keys = ON");
    initializeOrganizationStore(db);
    db.exec(`
      CREATE TABLE human_identities (
        id TEXT PRIMARY KEY,
        display_name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password_salt TEXT NOT NULL,
        password_digest TEXT NOT NULL,
        created_by TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      INSERT INTO human_identities(id,display_name,email,password_salt,password_digest,created_by,created_at)
      VALUES('human:legacy','Legacy Reviewer','legacy-reviewer@sidon.local','legacy-salt','legacy-digest','founder:local','2026-12-01T00:00:00.000Z');
    `);
    initializeIdentityStore(db);
    initializeIdentityStore(db);

    const columns = (db.pragma("table_info(human_identities)") as Array<{ name: string }>).map(column => column.name);
    assert.equal(columns.includes("password_salt"), false);
    assert.equal(columns.includes("password_digest"), false);
    const credential = db.prepare("SELECT version,password_salt,password_digest FROM identity_credentials WHERE identity_id='human:legacy'").get() as { version: number; password_salt: string; password_digest: string };
    assert.equal(credential.version, 1);
    assert.equal(credential.password_salt, "legacy-salt");
    assert.equal(credential.password_digest, "legacy-digest");
    const events = db.prepare("SELECT version,reason FROM identity_credential_events WHERE identity_id='human:legacy'").all() as Array<{ version: number; reason: string }>;
    assert.equal(events.length, 1);
    const migrationEvent = events[0];
    assert.ok(migrationEvent);
    assert.equal(migrationEvent.version, 1);
    assert.match(migrationEvent.reason, /migrated/);
    assert.deepEqual(db.pragma("foreign_key_check"), []);
  } finally {
    db.close();
  }
});


test("session inventory is account-scoped and revocation is idempotent", () => {
  const db = setup();
  try {
    const founder = bootstrapFounderIdentity(db, founderInput);
    const second = authenticateIdentity(db, { email: founderInput.email, password: founderInput.password });
    const sessions = listAuthenticatedSessions(db, founder.identity.id, founder.sessionId);
    assert.equal(sessions.length, 2);
    assert.equal(sessions.filter(session => session.status === "active").length, 2);
    assert.equal(sessions.find(session => session.id === founder.sessionId)?.current, true);
    assert.equal(sessions.some(session => "tokenDigest" in session), false);

    revokeOwnedAuthenticatedSession(db, second.sessionId, founder.identity.id);
    revokeOwnedAuthenticatedSession(db, second.sessionId, founder.identity.id);
    assert.equal(resolveAuthenticatedSession(db, second.sessionToken), null);
    const after = listAuthenticatedSessions(db, founder.identity.id, founder.sessionId);
    assert.equal(after.find(session => session.id === second.sessionId)?.status, "revoked");

    assert.throws(
      () => revokeOwnedAuthenticatedSession(db, founder.sessionId, "human:someone-else"),
      (error: unknown) => error instanceof IdentityStoreError && error.code === "SESSION_NOT_FOUND"
    );
  } finally {
    db.close();
  }
});

test("self-service password change keeps the current session and revokes all other sessions", () => {
  const db = setup();
  try {
    const founder = bootstrapFounderIdentity(db, founderInput);
    const other = authenticateIdentity(db, { email: founderInput.email, password: founderInput.password });
    const changed = changeAuthenticatedIdentityPassword(db, {
      currentPassword: founderInput.password,
      newPassword: "New-Founder-Password-2026"
    }, founder.identity.id, founder.sessionId);

    assert.equal(changed.id, founder.identity.id);
    assert.ok(resolveAuthenticatedSession(db, founder.sessionToken));
    assert.equal(resolveAuthenticatedSession(db, other.sessionToken), null);
    assert.throws(
      () => authenticateIdentity(db, { email: founderInput.email, password: founderInput.password }),
      (error: unknown) => error instanceof IdentityStoreError && error.code === "INVALID_CREDENTIALS"
    );
    assert.ok(resolveAuthenticatedSession(db, authenticateIdentity(db, {
      email: founderInput.email,
      password: "New-Founder-Password-2026"
    }).sessionToken));

    assert.throws(
      () => changeAuthenticatedIdentityPassword(db, {
        currentPassword: founderInput.password,
        newPassword: "Another-Founder-Password-2026"
      }, founder.identity.id, founder.sessionId),
      (error: unknown) => error instanceof IdentityStoreError && error.code === "INVALID_CURRENT_PASSWORD"
    );
    const events = db.prepare("SELECT version,reason FROM identity_credential_events WHERE identity_id=? ORDER BY version")
      .all(founder.identity.id) as Array<{ version: number; reason: string }>;
    assert.deepEqual(events.map(event => event.version), [1, 2]);
    assert.match(events[1]!.reason, /self-service/i);
    assert.equal(JSON.stringify(events).includes("New-Founder-Password-2026"), false);
  } finally {
    db.close();
  }
});


test("self-service password verification is rate-limited after repeated failures", () => {
  const db = setup();
  try {
    const founder = bootstrapFounderIdentity(db, founderInput);
    for (let attempt = 0; attempt < 10; attempt += 1) {
      assert.throws(
        () => changeAuthenticatedIdentityPassword(db, {
          currentPassword: "Incorrect-Founder-Password-2026",
          newPassword: "New-Founder-Password-2026"
        }, founder.identity.id, founder.sessionId),
        (error: unknown) => error instanceof IdentityStoreError && error.code === "INVALID_CURRENT_PASSWORD"
      );
    }
    assert.throws(
      () => changeAuthenticatedIdentityPassword(db, {
        currentPassword: "Incorrect-Founder-Password-2026",
        newPassword: "New-Founder-Password-2026"
      }, founder.identity.id, founder.sessionId),
      (error: unknown) => error instanceof IdentityStoreError && error.code === "LOGIN_RATE_LIMITED"
    );
    assert.ok(resolveAuthenticatedSession(db, founder.sessionToken));
    assert.ok(authenticateIdentity(db, {
      email: founderInput.email,
      password: founderInput.password
    }) === undefined ? false : true);
  } finally {
    db.close();
  }
});
