import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import Database from "better-sqlite3";
import {
  trustedIdentityCreateSchema,
  trustedIdentityLoginSchema,
  type TrustedIdentityRole
} from "@sidon/contracts";
import { resolveDefaultScope, setScopeMembership } from "./organization-store.js";
import type { RuntimePrincipal } from "./principal.js";

const SCRYPT_OPTIONS = { N: 32_768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const PASSWORD_BYTES = 64;
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const LOCKOUT_MS = 15 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 5;
const DUMMY_SALT = Buffer.alloc(16, 0x53);
const DUMMY_HASH = scryptSync("sidon-invalid-identity-password", DUMMY_SALT, PASSWORD_BYTES, SCRYPT_OPTIONS);

type Row = Record<string, unknown>;
type FounderActor = { type: "founder"; id: string };

export class IdentityStoreError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "IdentityStoreError";
  }
}

function requireFounder(actor: { type: string; id: string }): asserts actor is FounderActor {
  if (actor.type !== "founder") {
    throw new IdentityStoreError("FOUNDER_REQUIRED", "Only the local founder can provision or suspend trusted identities.");
  }
}

function tokenDigest(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function safeHashEqual(candidate: Buffer, expected: Buffer): boolean {
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

export function initializeIdentityStore(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS trusted_principals (
      actor_id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      display_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('reviewer','approver')),
      status TEXT NOT NULL CHECK(status IN ('active','suspended')),
      organization_id TEXT NOT NULL REFERENCES organizations(id),
      venture_id TEXT NOT NULL REFERENCES ventures(id),
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS principal_credentials (
      actor_id TEXT PRIMARY KEY REFERENCES trusted_principals(actor_id),
      salt_hex TEXT NOT NULL,
      password_hash_hex TEXT NOT NULL,
      failed_attempts INTEGER NOT NULL DEFAULT 0,
      locked_until TEXT,
      password_updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS principal_sessions (
      id TEXT PRIMARY KEY,
      actor_id TEXT NOT NULL REFERENCES trusted_principals(actor_id),
      token_hash TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      revoked_at TEXT
    );
    CREATE INDEX IF NOT EXISTS principal_sessions_actor_idx ON principal_sessions(actor_id, expires_at);
    CREATE TABLE IF NOT EXISTS identity_events (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      actor_id TEXT NOT NULL,
      event_type TEXT NOT NULL CHECK(event_type IN ('created','suspended')),
      changed_by TEXT NOT NULL,
      reason TEXT NOT NULL,
      occurred_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS principal_session_events (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      session_id TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      event_type TEXT NOT NULL CHECK(event_type IN ('created','revoked','expired')),
      changed_by TEXT NOT NULL,
      occurred_at TEXT NOT NULL
    );
    CREATE TRIGGER IF NOT EXISTS trusted_principals_identity_immutable
      BEFORE UPDATE OF username, display_name, role, organization_id, venture_id, created_by, created_at
      ON trusted_principals BEGIN
        SELECT RAISE(ABORT, 'trusted principal identity fields are immutable');
      END;
  `);
}

export function createTrustedIdentity(
  db: Database.Database,
  inputValue: unknown,
  actor: FounderActor
): {
  actorId: string;
  username: string;
  displayName: string;
  role: TrustedIdentityRole;
  status: "active";
  organizationId: string;
  ventureId: string;
  createdAt: string;
} {
  requireFounder(actor);
  const input = trustedIdentityCreateSchema.parse(inputValue);
  const actorId = `${input.role}:${randomUUID()}`;
  const now = new Date().toISOString();
  const salt = randomBytes(16);
  const passwordHash = scryptSync(input.initialPassword, salt, PASSWORD_BYTES, SCRYPT_OPTIONS);
  try {
    db.transaction(() => {
      db.prepare(`
        INSERT INTO trusted_principals(
          actor_id, username, display_name, role, status,
          organization_id, venture_id, created_by, created_at
        ) VALUES(?,?,?,?, 'active',?,?,?,?)
      `).run(actorId, input.username, input.displayName, input.role, input.scope.organizationId, input.scope.ventureId, actor.id, now);
      db.prepare(`
        INSERT INTO principal_credentials(actor_id, salt_hex, password_hash_hex, password_updated_at)
        VALUES(?,?,?,?)
      `).run(actorId, salt.toString("hex"), passwordHash.toString("hex"), now);
      setScopeMembership(db, {
        actorId,
        organizationId: input.scope.organizationId,
        ventureId: input.scope.ventureId,
        state: "granted",
        reason: `Provisioned trusted ${input.role} identity`
      }, actor);
      db.prepare("INSERT INTO identity_events(id,actor_id,event_type,changed_by,reason,occurred_at) VALUES(?,?,'created',?,?,?)")
        .run(randomUUID(), actorId, actor.id, `Trusted ${input.role} identity created`, now);
    })();
  } catch (error) {
    if (error instanceof Error && error.message.includes("UNIQUE constraint failed: trusted_principals.username")) {
      throw new IdentityStoreError("USERNAME_TAKEN", "That trusted identity username is already in use.");
    }
    throw error;
  }
  return {
    actorId,
    username: input.username,
    displayName: input.displayName,
    role: input.role,
    status: "active",
    organizationId: input.scope.organizationId,
    ventureId: input.scope.ventureId,
    createdAt: now
  };
}

export function listTrustedIdentities(db: Database.Database, actor: { type: string; id: string }): Array<{
  actorId: string;
  username: string;
  displayName: string;
  role: TrustedIdentityRole;
  status: "active" | "suspended";
  organizationId: string;
  ventureId: string;
  createdAt: string;
  lastLoginAt: string | null;
}> {
  requireFounder(actor);
  const rows = db.prepare(`
    SELECT p.*,
      (SELECT MAX(s.created_at) FROM principal_sessions s WHERE s.actor_id = p.actor_id) AS last_login_at
    FROM trusted_principals p
    ORDER BY p.created_at DESC, p.username
  `).all() as Row[];
  return rows.map(row => ({
    actorId: String(row.actor_id),
    username: String(row.username),
    displayName: String(row.display_name),
    role: String(row.role) as TrustedIdentityRole,
    status: String(row.status) as "active" | "suspended",
    organizationId: String(row.organization_id),
    ventureId: String(row.venture_id),
    createdAt: String(row.created_at),
    lastLoginAt: row.last_login_at === null ? null : String(row.last_login_at)
  }));
}

export function suspendTrustedIdentity(
  db: Database.Database,
  actorId: string,
  reason: string,
  actor: FounderActor
): void {
  requireFounder(actor);
  const row = db.prepare("SELECT * FROM trusted_principals WHERE actor_id=?").get(actorId) as Row | undefined;
  if (!row) throw new IdentityStoreError("IDENTITY_NOT_FOUND", "The trusted identity does not exist.");
  if (String(row.status) === "suspended") return;
  const now = new Date().toISOString();
  db.transaction(() => {
    db.prepare("UPDATE trusted_principals SET status='suspended' WHERE actor_id=?").run(actorId);
    db.prepare("UPDATE principal_sessions SET revoked_at=? WHERE actor_id=? AND revoked_at IS NULL").run(now, actorId);
    setScopeMembership(db, {
      actorId,
      organizationId: String(row.organization_id),
      ventureId: String(row.venture_id),
      state: "revoked",
      reason
    }, actor);
    db.prepare("INSERT INTO identity_events(id,actor_id,event_type,changed_by,reason,occurred_at) VALUES(?,?,'suspended',?,?,?)")
      .run(randomUUID(), actorId, actor.id, reason, now);
  })();
}

export function authenticateTrustedIdentity(db: Database.Database, inputValue: unknown): {
  sessionToken: string;
  principal: RuntimePrincipal;
} {
  const input = trustedIdentityLoginSchema.parse(inputValue);
  const row = db.prepare(`
    SELECT p.*, c.salt_hex, c.password_hash_hex, c.failed_attempts, c.locked_until
    FROM trusted_principals p
    JOIN principal_credentials c ON c.actor_id=p.actor_id
    WHERE p.username=?
  `).get(input.username) as Row | undefined;
  const salt = row ? Buffer.from(String(row.salt_hex), "hex") : DUMMY_SALT;
  const expectedHash = row ? Buffer.from(String(row.password_hash_hex), "hex") : DUMMY_HASH;
  const candidateHash = scryptSync(input.password, salt, PASSWORD_BYTES, SCRYPT_OPTIONS);
  const passwordMatches = safeHashEqual(candidateHash, expectedHash);
  const now = new Date();
  const locked = Boolean(row?.locked_until && Date.parse(String(row.locked_until)) > now.getTime());
  if (!row || !passwordMatches || String(row.status) !== "active" || locked) {
    if (row && String(row.status) === "active" && !locked) {
      const failedAttempts = Number(row.failed_attempts) + 1;
      const lockedUntil = failedAttempts >= MAX_FAILED_ATTEMPTS
        ? new Date(now.getTime() + LOCKOUT_MS).toISOString()
        : null;
      db.prepare("UPDATE principal_credentials SET failed_attempts=?, locked_until=? WHERE actor_id=?")
        .run(failedAttempts, lockedUntil, String(row.actor_id));
    }
    throw new IdentityStoreError("INVALID_CREDENTIALS", "The username or password is incorrect, or the identity is unavailable.");
  }

  const nowIso = now.toISOString();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();
  const sessionId = randomUUID();
  const sessionToken = randomBytes(32).toString("hex");
  const principal = db.transaction(() => {
    db.prepare("UPDATE principal_credentials SET failed_attempts=0, locked_until=NULL WHERE actor_id=?").run(String(row.actor_id));
    db.prepare("DELETE FROM principal_sessions WHERE expires_at <= ? OR revoked_at IS NOT NULL").run(nowIso);
    db.prepare("INSERT INTO principal_sessions(id,actor_id,token_hash,created_at,expires_at,last_seen_at) VALUES(?,?,?,?,?,?)")
      .run(sessionId, String(row.actor_id), tokenDigest(sessionToken), nowIso, expiresAt, nowIso);
    db.prepare("INSERT INTO principal_session_events(id,session_id,actor_id,event_type,changed_by,occurred_at) VALUES(?,?,?,'created',?,?)")
      .run(randomUUID(), sessionId, String(row.actor_id), String(row.actor_id), nowIso);
    return Object.freeze({
      actor: Object.freeze({ type: String(row.role) as TrustedIdentityRole, id: String(row.actor_id) }),
      displayName: String(row.display_name),
      defaultScope: Object.freeze(resolveDefaultScope(db, String(row.actor_id))),
      sessionId,
      sessionExpiresAt: expiresAt
    }) satisfies RuntimePrincipal;
  })();
  return { sessionToken, principal };
}

export function resolveTrustedSessionPrincipal(db: Database.Database, token: string): RuntimePrincipal | null {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const now = new Date().toISOString();
  const row = db.prepare(`
    SELECT s.id AS session_id, s.actor_id, s.expires_at, p.role, p.display_name
    FROM principal_sessions s
    JOIN trusted_principals p ON p.actor_id=s.actor_id
    WHERE s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at > ? AND p.status='active'
  `).get(tokenDigest(token), now) as Row | undefined;
  if (!row) return null;
  try {
    const defaultScope = resolveDefaultScope(db, String(row.actor_id));
    db.prepare("UPDATE principal_sessions SET last_seen_at=? WHERE id=?").run(now, String(row.session_id));
    return Object.freeze({
      actor: Object.freeze({ type: String(row.role) as TrustedIdentityRole, id: String(row.actor_id) }),
      displayName: String(row.display_name),
      defaultScope: Object.freeze(defaultScope),
      sessionId: String(row.session_id),
      sessionExpiresAt: String(row.expires_at)
    });
  } catch {
    return null;
  }
}

export function revokeTrustedSession(db: Database.Database, token: string, actor: { id: string }): boolean {
  if (!/^[a-f0-9]{64}$/.test(token)) return false;
  const now = new Date().toISOString();
  const row = db.prepare("SELECT id, actor_id FROM principal_sessions WHERE token_hash=? AND revoked_at IS NULL").get(tokenDigest(token)) as Row | undefined;
  if (!row) return false;
  db.transaction(() => {
    db.prepare("UPDATE principal_sessions SET revoked_at=? WHERE id=? AND revoked_at IS NULL").run(now, String(row.id));
    db.prepare("INSERT INTO principal_session_events(id,session_id,actor_id,event_type,changed_by,occurred_at) VALUES(?,?,?,'revoked',?,?)")
      .run(randomUUID(), String(row.id), String(row.actor_id), actor.id, now);
  })();
  return true;
}
