import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import Database from "better-sqlite3";
import {
  identityBootstrapSchema,
  identityCreateSchema,
  identityLoginSchema,
  identityStatusChangeSchema,
  identityCredentialResetSchema,
  identityPasswordChangeSchema,
  type IdentityRecord
} from "@sidon/contracts";

type Row = Record<string, unknown>;
type IdentityActor = { type: "founder" | "human"; id: string };

export class IdentityStoreError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "IdentityStoreError";
  }
}

export type AuthenticatedSession = {
  sessionToken: string;
  sessionId: string;
  identity: IdentityRecord;
  expiresAt: string;
};

const SESSION_LIFETIME_MS = 12 * 60 * 60 * 1000;
const PASSWORD_BYTES = 64;

function actorType(id: string): "founder" | "human" {
  return id === "founder:local" ? "founder" : "human";
}

function passwordDigest(password: string, salt: Buffer): Buffer {
  return scryptSync(password, salt, PASSWORD_BYTES);
}

function tokenDigest(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

function latestStatus(db: Database.Database, identityId: string): "active" | "suspended" | null {
  const row = db.prepare("SELECT status FROM identity_status_events WHERE identity_id=? ORDER BY sequence DESC LIMIT 1")
    .get(identityId) as Row | undefined;
  return row ? String(row.status) as "active" | "suspended" : null;
}

function toIdentity(row: Row, status: "active" | "suspended"): IdentityRecord {
  return {
    id: String(row.id),
    displayName: String(row.display_name),
    email: String(row.email),
    actorType: actorType(String(row.id)),
    status,
    createdAt: String(row.created_at)
  };
}

function revokeActiveSessions(db: Database.Database, identityId: string, actorId: string, reason: string, occurredAt: string): void {
  const activeSessions = db.prepare(`
    SELECT session.id
    FROM auth_sessions AS session
    WHERE session.identity_id=?
      AND session.expires_at>?
      AND (
        SELECT event_type FROM auth_session_events
        WHERE session_id=session.id ORDER BY sequence DESC LIMIT 1
      )='issued'
  `).all(identityId, occurredAt) as Row[];
  const revoke = db.prepare("INSERT INTO auth_session_events(id,session_id,event_type,actor_id,reason,occurred_at) VALUES(?,?,'revoked',?,?,?)");
  for (const session of activeSessions) {
    revoke.run(randomUUID(), String(session.id), actorId, reason, occurredAt);
  }
}

function findIdentityByEmail(db: Database.Database, email: string): Row | undefined {
  return db.prepare("SELECT * FROM human_identities WHERE email=?").get(email.toLowerCase()) as Row | undefined;
}

function issueSession(db: Database.Database, identity: IdentityRecord, now = new Date()): AuthenticatedSession {
  const sessionToken = randomBytes(32).toString("base64url");
  const sessionId = randomUUID();
  const issuedAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + SESSION_LIFETIME_MS).toISOString();
  const transaction = db.transaction(() => {
    db.prepare("INSERT INTO auth_sessions(id,identity_id,token_digest,issued_at,expires_at) VALUES(?,?,?,?,?)")
      .run(sessionId, identity.id, tokenDigest(sessionToken), issuedAt, expiresAt);
    db.prepare("INSERT INTO auth_session_events(id,session_id,event_type,actor_id,reason,occurred_at) VALUES(?,?,'issued',?,'Authenticated desktop session',?)")
      .run(randomUUID(), sessionId, identity.id, issuedAt);
  });
  transaction();
  return { sessionToken, sessionId, identity, expiresAt };
}

export function initializeIdentityStore(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS human_identities (
      id TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS identity_status_events (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      identity_id TEXT NOT NULL REFERENCES human_identities(id),
      status TEXT NOT NULL CHECK(status IN ('active','suspended')),
      actor_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      occurred_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS identity_status_events_latest_idx ON identity_status_events(identity_id, sequence DESC);
    CREATE TABLE IF NOT EXISTS identity_credentials (
      identity_id TEXT PRIMARY KEY REFERENCES human_identities(id),
      version INTEGER NOT NULL CHECK(version > 0),
      password_salt TEXT NOT NULL,
      password_digest TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS identity_credential_events (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      identity_id TEXT NOT NULL REFERENCES human_identities(id),
      version INTEGER NOT NULL CHECK(version > 0),
      actor_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      occurred_at TEXT NOT NULL,
      UNIQUE(identity_id, version)
    );
    CREATE INDEX IF NOT EXISTS identity_credential_events_latest_idx ON identity_credential_events(identity_id, version DESC);
    CREATE TRIGGER IF NOT EXISTS identity_credential_events_no_update BEFORE UPDATE ON identity_credential_events BEGIN
      SELECT RAISE(ABORT, 'identity credential event history is append-only');
    END;
    CREATE TRIGGER IF NOT EXISTS identity_credential_events_no_delete BEFORE DELETE ON identity_credential_events BEGIN
      SELECT RAISE(ABORT, 'identity credential event history is append-only');
    END;
    CREATE TABLE IF NOT EXISTS auth_login_events (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL,
      outcome TEXT NOT NULL CHECK(outcome IN ('success','failure')),
      attempted_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS auth_login_events_email_time_idx ON auth_login_events(email, attempted_at);
    CREATE TRIGGER IF NOT EXISTS auth_login_events_no_update BEFORE UPDATE ON auth_login_events BEGIN
      SELECT RAISE(ABORT, 'authentication attempt history is append-only');
    END;
    CREATE TRIGGER IF NOT EXISTS auth_login_events_no_delete BEFORE DELETE ON auth_login_events BEGIN
      SELECT RAISE(ABORT, 'authentication attempt history is append-only');
    END;
    CREATE TABLE IF NOT EXISTS auth_sessions (
      id TEXT PRIMARY KEY,
      identity_id TEXT NOT NULL REFERENCES human_identities(id),
      token_digest TEXT NOT NULL UNIQUE,
      issued_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS auth_session_events (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      session_id TEXT NOT NULL REFERENCES auth_sessions(id),
      event_type TEXT NOT NULL CHECK(event_type IN ('issued','revoked')),
      actor_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      occurred_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS auth_sessions_identity_idx ON auth_sessions(identity_id, expires_at);
    CREATE TRIGGER IF NOT EXISTS human_identities_no_update BEFORE UPDATE ON human_identities BEGIN
      SELECT RAISE(ABORT, 'identity records are immutable');
    END;
    CREATE TRIGGER IF NOT EXISTS human_identities_no_delete BEFORE DELETE ON human_identities BEGIN
      SELECT RAISE(ABORT, 'identity records are immutable');
    END;
    CREATE TRIGGER IF NOT EXISTS identity_status_events_no_update BEFORE UPDATE ON identity_status_events BEGIN
      SELECT RAISE(ABORT, 'identity status history is append-only');
    END;
    CREATE TRIGGER IF NOT EXISTS identity_status_events_no_delete BEFORE DELETE ON identity_status_events BEGIN
      SELECT RAISE(ABORT, 'identity status history is append-only');
    END;
    CREATE TRIGGER IF NOT EXISTS auth_sessions_no_update BEFORE UPDATE ON auth_sessions BEGIN
      SELECT RAISE(ABORT, 'authentication sessions are immutable');
    END;
    CREATE TRIGGER IF NOT EXISTS auth_sessions_no_delete BEFORE DELETE ON auth_sessions BEGIN
      SELECT RAISE(ABORT, 'authentication sessions are immutable');
    END;
    CREATE INDEX IF NOT EXISTS auth_session_events_latest_idx ON auth_session_events(session_id, sequence DESC);
    CREATE TRIGGER IF NOT EXISTS auth_session_events_no_update BEFORE UPDATE ON auth_session_events BEGIN
      SELECT RAISE(ABORT, 'authentication session history is append-only');
    END;
    CREATE TRIGGER IF NOT EXISTS auth_session_events_no_delete BEFORE DELETE ON auth_session_events BEGIN
      SELECT RAISE(ABORT, 'authentication session history is append-only');
    END;
  `);

  const identityColumns = db.pragma("table_info(human_identities)") as Array<{ name: string }>;
  const hasLegacySalt = identityColumns.some(column => column.name === "password_salt");
  const hasLegacyDigest = identityColumns.some(column => column.name === "password_digest");
  if (hasLegacySalt !== hasLegacyDigest) {
    throw new IdentityStoreError("IDENTITY_SCHEMA_UNSUPPORTED", "The stored identity credential schema is incomplete; automatic migration was stopped.");
  }
  if (hasLegacySalt && hasLegacyDigest) {
    db.exec(`
      INSERT INTO identity_credentials(identity_id,version,password_salt,password_digest,updated_at)
      SELECT id, 1, password_salt, password_digest, created_at
      FROM human_identities
      WHERE NOT EXISTS (
        SELECT 1 FROM identity_credentials WHERE identity_id=human_identities.id
      );
      INSERT INTO identity_credential_events(id,identity_id,version,actor_id,reason,occurred_at)
      SELECT lower(hex(randomblob(16))), id, 1, created_by, 'Initial credential migrated to version 1', created_at
      FROM human_identities
      WHERE NOT EXISTS (
        SELECT 1 FROM identity_credential_events WHERE identity_id=human_identities.id
      );
      DROP TRIGGER IF EXISTS human_identities_no_update;
      ALTER TABLE human_identities DROP COLUMN password_salt;
      ALTER TABLE human_identities DROP COLUMN password_digest;
      CREATE TRIGGER human_identities_no_update BEFORE UPDATE ON human_identities BEGIN
        SELECT RAISE(ABORT, 'identity records are immutable');
      END;
    `);
  }
}

export function identityBootstrapRequired(db: Database.Database): boolean {
  return Number((db.prepare("SELECT COUNT(*) AS count FROM human_identities").get() as Row).count) === 0;
}

export function bootstrapFounderIdentity(db: Database.Database, inputValue: unknown): AuthenticatedSession {
  const input = identityBootstrapSchema.parse(inputValue);
  const transaction = db.transaction(() => {
    if (!identityBootstrapRequired(db)) {
      throw new IdentityStoreError("BOOTSTRAP_ALREADY_COMPLETED", "The initial founder account has already been created.");
    }
    const salt = randomBytes(16);
    const digest = passwordDigest(input.password, salt);
    const now = new Date().toISOString();
    db.prepare("INSERT INTO human_identities(id,display_name,email,created_by,created_at) VALUES('founder:local',?,?, 'founder:local',?)")
      .run(input.displayName, input.email, now);
    db.prepare("INSERT INTO identity_status_events(id,identity_id,status,actor_id,reason,occurred_at) VALUES(?,'founder:local','active','founder:local','Initial founder account bootstrap',?)")
      .run(randomUUID(), now);
    db.prepare("INSERT INTO identity_credentials(identity_id,version,password_salt,password_digest,updated_at) VALUES('founder:local',1,?,?,?)")
      .run(salt.toString("hex"), digest.toString("hex"), now);
    db.prepare("INSERT INTO identity_credential_events(id,identity_id,version,actor_id,reason,occurred_at) VALUES(?,'founder:local',1,'founder:local','Initial founder credential',?)")
      .run(randomUUID(), now);
    const identity = toIdentity(
      db.prepare("SELECT * FROM human_identities WHERE id='founder:local'").get() as Row,
      "active"
    );
    return issueSession(db, identity);
  });
  return transaction();
}

function recordLoginAttempt(db: Database.Database, email: string, outcome: "success" | "failure"): void {
  db.prepare("INSERT INTO auth_login_events(id,email,outcome,attempted_at) VALUES(?,?,?,?)")
    .run(randomUUID(), email, outcome, new Date().toISOString());
}

export function authenticateIdentity(db: Database.Database, inputValue: unknown): AuthenticatedSession {
  const input = identityLoginSchema.parse(inputValue);
  const cutoff = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const failures = Number((db.prepare("SELECT COUNT(*) AS count FROM auth_login_events WHERE email=? AND outcome='failure' AND attempted_at>=?")
    .get(input.email, cutoff) as Row).count);
  if (failures >= 10) {
    throw new IdentityStoreError("LOGIN_RATE_LIMITED", "Too many unsuccessful sign-in attempts. Wait 15 minutes before trying again.");
  }
  const row = findIdentityByEmail(db, input.email);
  if (!row || latestStatus(db, String(row.id)) !== "active") {
    passwordDigest(input.password, Buffer.alloc(16));
    recordLoginAttempt(db, input.email, "failure");
    throw new IdentityStoreError("INVALID_CREDENTIALS", "The email or password is incorrect.");
  }
  const credential = db.prepare("SELECT password_salt,password_digest FROM identity_credentials WHERE identity_id=?")
    .get(String(row.id)) as Row | undefined;
  if (!credential) {
    passwordDigest(input.password, Buffer.alloc(16));
    recordLoginAttempt(db, input.email, "failure");
    throw new IdentityStoreError("INVALID_CREDENTIALS", "The email or password is incorrect.");
  }
  const salt = Buffer.from(String(credential.password_salt), "hex");
  const expected = Buffer.from(String(credential.password_digest), "hex");
  const candidate = passwordDigest(input.password, salt);
  if (candidate.length !== expected.length || !timingSafeEqual(candidate, expected)) {
    recordLoginAttempt(db, input.email, "failure");
    throw new IdentityStoreError("INVALID_CREDENTIALS", "The email or password is incorrect.");
  }
  recordLoginAttempt(db, input.email, "success");
  return issueSession(db, toIdentity(row, "active"));
}

export function createHumanIdentity(
  db: Database.Database,
  inputValue: unknown,
  actor: IdentityActor
): IdentityRecord {
  if (actor.type !== "founder" || actor.id !== "founder:local") {
    throw new IdentityStoreError("IDENTITY_ADMIN_UNAUTHORIZED", "Only the local founder may provision human identities.");
  }
  const input = identityCreateSchema.parse(inputValue);
  const id = `human:${randomUUID()}`;
  const salt = randomBytes(16);
  const digest = passwordDigest(input.password, salt);
  const now = new Date().toISOString();
  const transaction = db.transaction(() => {
    try {
      db.prepare("INSERT INTO human_identities(id,display_name,email,created_by,created_at) VALUES(?,?,?,?,?)")
        .run(id, input.displayName, input.email, actor.id, now);
    } catch (error) {
      if (error instanceof Error && error.message.includes("UNIQUE")) {
        throw new IdentityStoreError("IDENTITY_EMAIL_EXISTS", "An identity with this email address already exists.");
      }
      throw error;
    }
    db.prepare("INSERT INTO identity_status_events(id,identity_id,status,actor_id,reason,occurred_at) VALUES(?,?, 'active',?,'Identity provisioned by founder',?)")
      .run(randomUUID(), id, actor.id, now);
    db.prepare("INSERT INTO identity_credentials(identity_id,version,password_salt,password_digest,updated_at) VALUES(?,1,?,?,?)")
      .run(id, salt.toString("hex"), digest.toString("hex"), now);
    db.prepare("INSERT INTO identity_credential_events(id,identity_id,version,actor_id,reason,occurred_at) VALUES(?,?,1,?,'Initial credential',?)")
      .run(randomUUID(), id, actor.id, now);
    const row = db.prepare("SELECT * FROM human_identities WHERE id=?").get(id) as Row;
    return toIdentity(row, "active");
  });
  return transaction();
}

export function listHumanIdentities(db: Database.Database, actor: IdentityActor): IdentityRecord[] {
  if (actor.type !== "founder" || actor.id !== "founder:local") {
    throw new IdentityStoreError("IDENTITY_ADMIN_UNAUTHORIZED", "Only the local founder may list provisioned human identities.");
  }
  const rows = db.prepare("SELECT * FROM human_identities ORDER BY created_at,id").all() as Row[];
  return rows.map(row => toIdentity(row, latestStatus(db, String(row.id)) ?? "suspended"));
}

export function setHumanIdentityStatus(
  db: Database.Database,
  inputValue: unknown,
  actor: IdentityActor
): IdentityRecord {
  if (actor.type !== "founder" || actor.id !== "founder:local") {
    throw new IdentityStoreError("IDENTITY_ADMIN_UNAUTHORIZED", "Only the local founder may change identity status.");
  }
  const input = identityStatusChangeSchema.parse(inputValue);
  if (!input.identityId.startsWith("human:")) {
    throw new IdentityStoreError("FOUNDER_STATUS_PROTECTED", "The local founder identity cannot be suspended or reactivated through identity administration.");
  }

  const transaction = db.transaction(() => {
    const row = db.prepare("SELECT * FROM human_identities WHERE id=?").get(input.identityId) as Row | undefined;
    if (!row) throw new IdentityStoreError("IDENTITY_NOT_FOUND", "The requested identity does not exist.");
    const currentStatus = latestStatus(db, input.identityId);
    if (!currentStatus) throw new IdentityStoreError("IDENTITY_STATUS_MISSING", "The identity has no valid status history.");
    if (currentStatus === input.status) return toIdentity(row, currentStatus);

    const now = new Date().toISOString();
    db.prepare("INSERT INTO identity_status_events(id,identity_id,status,actor_id,reason,occurred_at) VALUES(?,?,?,?,?,?)")
      .run(randomUUID(), input.identityId, input.status, actor.id, input.reason, now);

    if (input.status === "suspended") {
      revokeActiveSessions(db, input.identityId, actor.id, `Identity suspended: ${input.reason}`, now);
    }

    return toIdentity(row, input.status);
  });
  return transaction();
}

export function resetHumanIdentityCredential(
  db: Database.Database,
  inputValue: unknown,
  actor: IdentityActor
): IdentityRecord {
  if (actor.type !== "founder" || actor.id !== "founder:local") {
    throw new IdentityStoreError("IDENTITY_ADMIN_UNAUTHORIZED", "Only the local founder may reset a human identity credential.");
  }
  const input = identityCredentialResetSchema.parse(inputValue);
  if (!input.identityId.startsWith("human:")) {
    throw new IdentityStoreError("FOUNDER_CREDENTIAL_PROTECTED", "The local founder credential cannot be reset through human identity administration.");
  }

  const transaction = db.transaction(() => {
    const row = db.prepare("SELECT * FROM human_identities WHERE id=?").get(input.identityId) as Row | undefined;
    if (!row) throw new IdentityStoreError("IDENTITY_NOT_FOUND", "The requested identity does not exist.");

    const salt = randomBytes(16);
    const digest = passwordDigest(input.newPassword, salt);
    const now = new Date().toISOString();
    const currentCredential = db.prepare("SELECT version FROM identity_credentials WHERE identity_id=?")
      .get(input.identityId) as Row | undefined;
    if (!currentCredential) throw new IdentityStoreError("IDENTITY_CREDENTIAL_MISSING", "The identity has no active credential record.");
    const version = Number(currentCredential.version) + 1;

    db.prepare("UPDATE identity_credentials SET version=?,password_salt=?,password_digest=?,updated_at=? WHERE identity_id=?")
      .run(version, salt.toString("hex"), digest.toString("hex"), now, input.identityId);
    db.prepare("INSERT INTO identity_credential_events(id,identity_id,version,actor_id,reason,occurred_at) VALUES(?,?,?,?,?,?)")
      .run(randomUUID(), input.identityId, version, actor.id, input.reason, now);

    revokeActiveSessions(db, input.identityId, actor.id, `Credential reset: ${input.reason}`, now);
    return toIdentity(row, latestStatus(db, input.identityId) ?? "suspended");
  });
  return transaction();
}

export function resolveAuthenticatedSession(db: Database.Database, token: string): {
  identity: IdentityRecord;
  sessionId: string;
} | null {
  if (!token || token.length > 256) return null;
  const digest = tokenDigest(token);
  const row = db.prepare("SELECT * FROM auth_sessions WHERE token_digest=?").get(digest) as Row | undefined;
  if (!row || Date.parse(String(row.expires_at)) <= Date.now()) return null;
  const event = db.prepare("SELECT event_type FROM auth_session_events WHERE session_id=? ORDER BY sequence DESC LIMIT 1")
    .get(String(row.id)) as Row | undefined;
  if (!event || event.event_type !== "issued") return null;
  const identityRow = db.prepare("SELECT * FROM human_identities WHERE id=?").get(String(row.identity_id)) as Row | undefined;
  if (!identityRow || latestStatus(db, String(row.identity_id)) !== "active") return null;
  return {
    identity: toIdentity(identityRow, "active"),
    sessionId: String(row.id)
  };
}

export function revokeAuthenticatedSession(
  db: Database.Database,
  sessionId: string,
  actorId: string,
  reason = "User logged out"
): void {
  const transaction = db.transaction(() => {
    const row = db.prepare("SELECT identity_id FROM auth_sessions WHERE id=?").get(sessionId) as Row | undefined;
    if (!row || String(row.identity_id) !== actorId) {
      throw new IdentityStoreError("SESSION_NOT_FOUND", "The authenticated session does not exist.");
    }
    const latest = db.prepare("SELECT event_type FROM auth_session_events WHERE session_id=? ORDER BY sequence DESC LIMIT 1")
      .get(sessionId) as Row | undefined;
    if (latest?.event_type === "revoked") return;
    db.prepare("INSERT INTO auth_session_events(id,session_id,event_type,actor_id,reason,occurred_at) VALUES(?,?,'revoked',?,?,?)")
      .run(randomUUID(), sessionId, actorId, reason, new Date().toISOString());
  });
  transaction();
}


export type AuthSessionRecord = {
  id: string;
  issuedAt: string;
  expiresAt: string;
  status: "active" | "revoked" | "expired";
  current: boolean;
};

export function listAuthenticatedSessions(
  db: Database.Database,
  identityId: string,
  currentSessionId: string
): AuthSessionRecord[] {
  const rows = db.prepare(`
    SELECT session.id, session.issued_at, session.expires_at,
      (SELECT event_type FROM auth_session_events
       WHERE session_id=session.id ORDER BY sequence DESC LIMIT 1) AS latest_event
    FROM auth_sessions AS session
    WHERE session.identity_id=?
    ORDER BY session.issued_at DESC, session.id DESC
    LIMIT 100
  `).all(identityId) as Row[];

  const now = Date.now();
  return rows.map(row => {
    const expiresAt = String(row.expires_at);
    const latestEvent = String(row.latest_event ?? "");
    const status: AuthSessionRecord["status"] = latestEvent !== "issued"
      ? "revoked"
      : Date.parse(expiresAt) <= now ? "expired" : "active";
    return {
      id: String(row.id),
      issuedAt: String(row.issued_at),
      expiresAt,
      status,
      current: String(row.id) === currentSessionId
    };
  });
}

export function revokeOwnedAuthenticatedSession(
  db: Database.Database,
  sessionId: string,
  identityId: string,
  reason = "Session revoked by account owner"
): void {
  const transaction = db.transaction(() => {
    const row = db.prepare("SELECT identity_id,expires_at FROM auth_sessions WHERE id=?").get(sessionId) as Row | undefined;
    if (!row || String(row.identity_id) !== identityId) {
      throw new IdentityStoreError("SESSION_NOT_FOUND", "The requested session does not exist.");
    }
    const latest = db.prepare("SELECT event_type FROM auth_session_events WHERE session_id=? ORDER BY sequence DESC LIMIT 1")
      .get(sessionId) as Row | undefined;
    if (latest?.event_type === "revoked") return;
    if (Date.parse(String(row.expires_at)) <= Date.now()) {
      throw new IdentityStoreError("SESSION_NOT_ACTIVE", "The requested session has already expired.");
    }
    db.prepare("INSERT INTO auth_session_events(id,session_id,event_type,actor_id,reason,occurred_at) VALUES(?,?,'revoked',?,?,?)")
      .run(randomUUID(), sessionId, identityId, reason, new Date().toISOString());
  });
  transaction();
}

export function changeAuthenticatedIdentityPassword(
  db: Database.Database,
  inputValue: unknown,
  identityId: string,
  currentSessionId: string
): IdentityRecord {
  const input = identityPasswordChangeSchema.parse(inputValue);
  const identityEmailRow = db.prepare("SELECT email FROM human_identities WHERE id=?").get(identityId) as Row | undefined;
  if (!identityEmailRow) throw new IdentityStoreError("IDENTITY_NOT_ACTIVE", "The authenticated identity is not active.");
  const email = String(identityEmailRow.email);
  const cutoff = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const recentFailures = Number((db.prepare("SELECT COUNT(*) AS count FROM auth_login_events WHERE email=? AND outcome='failure' AND attempted_at>=?")
    .get(email, cutoff) as Row).count);
  if (recentFailures >= 10) {
    throw new IdentityStoreError("LOGIN_RATE_LIMITED", "Too many unsuccessful credential attempts. Wait 15 minutes before trying again.");
  }
  const transaction = db.transaction(() => {
    const identityRow = db.prepare("SELECT * FROM human_identities WHERE id=?").get(identityId) as Row | undefined;
    if (!identityRow || latestStatus(db, identityId) !== "active") {
      throw new IdentityStoreError("IDENTITY_NOT_ACTIVE", "The authenticated identity is not active.");
    }

    const sessionRow = db.prepare("SELECT identity_id, expires_at FROM auth_sessions WHERE id=?").get(currentSessionId) as Row | undefined;
    const sessionEvent = db.prepare("SELECT event_type FROM auth_session_events WHERE session_id=? ORDER BY sequence DESC LIMIT 1")
      .get(currentSessionId) as Row | undefined;
    if (!sessionRow || String(sessionRow.identity_id) !== identityId
      || Date.parse(String(sessionRow.expires_at)) <= Date.now()
      || sessionEvent?.event_type !== "issued") {
      throw new IdentityStoreError("SESSION_INVALID", "The current session is no longer active. Sign in again.");
    }

    const credential = db.prepare("SELECT version,password_salt,password_digest FROM identity_credentials WHERE identity_id=?")
      .get(identityId) as Row | undefined;
    if (!credential) throw new IdentityStoreError("IDENTITY_CREDENTIAL_MISSING", "The identity has no active credential record.");
    const salt = Buffer.from(String(credential.password_salt), "hex");
    const expected = Buffer.from(String(credential.password_digest), "hex");
    const candidate = passwordDigest(input.currentPassword, salt);
    if (candidate.length !== expected.length || !timingSafeEqual(candidate, expected)) {
      throw new IdentityStoreError("INVALID_CURRENT_PASSWORD", "The current password is incorrect.");
    }

    const newSalt = randomBytes(16);
    const newDigest = passwordDigest(input.newPassword, newSalt);
    const now = new Date().toISOString();
    const version = Number(credential.version) + 1;
    db.prepare("UPDATE identity_credentials SET version=?,password_salt=?,password_digest=?,updated_at=? WHERE identity_id=?")
      .run(version, newSalt.toString("hex"), newDigest.toString("hex"), now, identityId);
    db.prepare("INSERT INTO identity_credential_events(id,identity_id,version,actor_id,reason,occurred_at) VALUES(?,?,?,?,?,?)")
      .run(randomUUID(), identityId, version, identityId, "Self-service password change", now);

    const otherActiveSessions = db.prepare(`
      SELECT session.id
      FROM auth_sessions AS session
      WHERE session.identity_id=? AND session.id<>? AND session.expires_at>?
        AND (SELECT event_type FROM auth_session_events
             WHERE session_id=session.id ORDER BY sequence DESC LIMIT 1)='issued'
    `).all(identityId, currentSessionId, now) as Row[];
    const revoke = db.prepare("INSERT INTO auth_session_events(id,session_id,event_type,actor_id,reason,occurred_at) VALUES(?,?,'revoked',?,?,?)");
    for (const session of otherActiveSessions) {
      revoke.run(randomUUID(), String(session.id), identityId, "Other sessions revoked after password change", now);
    }
    return toIdentity(identityRow, "active");
  });
  try {
    const identity = transaction();
    recordLoginAttempt(db, email, "success");
    return identity;
  } catch (error) {
    if (error instanceof IdentityStoreError && error.code === "INVALID_CURRENT_PASSWORD") {
      recordLoginAttempt(db, email, "failure");
    }
    throw error;
  }
}
