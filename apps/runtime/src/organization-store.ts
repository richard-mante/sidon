import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import { organizationCreateSchema, ventureCreateSchema, workspaceCreateSchema, type OrganizationRecord, type PrincipalScope, type VentureRecord } from "@sidon/contracts";
import { getWorkspaceRole, recordWorkspaceRole } from "./workspace-authorization.js";
import { recordOrganizationWorkspaceMembership } from "./workspace-membership-registry.js";
import { createOrganizationWorkspaceRecord } from "./workspace-registry-store.js";

type Row = Record<string, unknown>;
type FounderActor = { type: "founder"; id: string };
type WorkspaceCreator = { type: "founder" | "human"; id: string };
type MembershipState = "granted" | "revoked";

export class OrganizationStoreError extends Error {
  constructor(readonly code: string, message: string) { super(message); this.name = "OrganizationStoreError"; }
}

function recordInitialRoleIfAvailable(
  db: Database.Database,
  actorId: string,
  organizationId: string,
  role: "owner" | "member",
  reason: string,
  occurredAt: string,
  changedBy = actorId
): void {
  const table = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='workspace_role_events'").get();
  if (!table) return;
  const existing = db.prepare(
    "SELECT event_type FROM workspace_role_events WHERE actor_id=? AND organization_id=? ORDER BY sequence DESC LIMIT 1"
  ).get(actorId, organizationId) as Row | undefined;
  if (existing?.event_type === "granted") return;
  db.prepare(`
    INSERT INTO workspace_role_events
      (id,actor_id,organization_id,role,event_type,changed_by,reason,occurred_at)
    VALUES(?,?,?,?,'granted',?,?,?)
  `).run(randomUUID(), actorId, organizationId, role, changedBy, reason, occurredAt);
  recordOrganizationWorkspaceMembership(db, {
    actorId,
    organizationId,
    role,
    state: "granted",
    changedBy,
    reason,
    occurredAt
  });
}

export function initializeOrganizationStore(db: Database.Database): void {
  db.exec([
    "CREATE TABLE IF NOT EXISTS organizations (id TEXT PRIMARY KEY, name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE, status TEXT NOT NULL CHECK(status IN ('active','suspended')), created_by TEXT NOT NULL, created_at TEXT NOT NULL)",
    "CREATE TABLE IF NOT EXISTS ventures (id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id), name TEXT NOT NULL, slug TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('active','archived')), created_by TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(organization_id, slug))",
    "CREATE INDEX IF NOT EXISTS ventures_org_created_idx ON ventures(organization_id, created_at)",
    "CREATE UNIQUE INDEX IF NOT EXISTS ventures_org_id_unique ON ventures(organization_id, id)",
    "CREATE TABLE IF NOT EXISTS scope_membership_events (sequence INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, actor_id TEXT NOT NULL, organization_id TEXT NOT NULL REFERENCES organizations(id), venture_id TEXT REFERENCES ventures(id), event_type TEXT NOT NULL CHECK(event_type IN ('granted','revoked')), changed_by TEXT NOT NULL, reason TEXT NOT NULL, occurred_at TEXT NOT NULL)",
    "CREATE INDEX IF NOT EXISTS scope_membership_lookup_idx ON scope_membership_events(actor_id, organization_id, venture_id, sequence)",
    "CREATE TRIGGER IF NOT EXISTS organizations_no_update BEFORE UPDATE ON organizations BEGIN SELECT RAISE(ABORT, 'organization records are immutable'); END",
    "CREATE TRIGGER IF NOT EXISTS organizations_no_delete BEFORE DELETE ON organizations BEGIN SELECT RAISE(ABORT, 'organization records are immutable'); END",
    "CREATE TRIGGER IF NOT EXISTS ventures_no_update BEFORE UPDATE ON ventures BEGIN SELECT RAISE(ABORT, 'venture records are immutable'); END",
    "CREATE TRIGGER IF NOT EXISTS ventures_no_delete BEFORE DELETE ON ventures BEGIN SELECT RAISE(ABORT, 'venture records are immutable'); END",
    "CREATE TRIGGER IF NOT EXISTS scope_membership_events_no_update BEFORE UPDATE ON scope_membership_events BEGIN SELECT RAISE(ABORT, 'scope membership history is append-only'); END",
    "CREATE TRIGGER IF NOT EXISTS scope_membership_events_no_delete BEFORE DELETE ON scope_membership_events BEGIN SELECT RAISE(ABORT, 'scope membership history is append-only'); END"
  ].join(";"));
  const now = new Date().toISOString();
  const seed = db.transaction(() => {
    db.prepare("INSERT OR IGNORE INTO organizations(id,name,slug,status,created_by,created_at) VALUES('founder','Founder Workspace','founder','active','founder:local',?)").run(now);
    db.prepare("INSERT OR IGNORE INTO ventures(id,organization_id,name,slug,status,created_by,created_at) VALUES('sandbox','founder','Sandbox Venture','sandbox','active','founder:local',?)").run(now);
    const existing = db.prepare("SELECT 1 FROM scope_membership_events WHERE actor_id='founder:local' AND organization_id='founder' AND venture_id IS NULL LIMIT 1").get();
    if (!existing) db.prepare("INSERT INTO scope_membership_events(id,actor_id,organization_id,venture_id,event_type,changed_by,reason,occurred_at) VALUES(?,'founder:local','founder',NULL,'granted','founder:local','Initial local founder ownership',?)").run(randomUUID(), now);
    recordInitialRoleIfAvailable(db, "founder:local", "founder", "owner", "Initial local founder ownership", now);
  });
  seed();
}

function requireFounder(actor: FounderActor): void {
  if (actor.type !== "founder" || actor.id !== "founder:local") throw new OrganizationStoreError("ORGANIZATION_ADMIN_UNAUTHORIZED", "Only the authenticated local founder may administer organizations and ventures.");
}

function latestMembership(db: Database.Database, actorId: string, organizationId: string, ventureId: string | null): MembershipState | null {
  const row = db.prepare("SELECT event_type FROM scope_membership_events WHERE actor_id=? AND organization_id=? AND venture_id IS ? ORDER BY sequence DESC LIMIT 1").get(actorId, organizationId, ventureId) as Row | undefined;
  return row ? String(row.event_type) as MembershipState : null;
}

export function assertOrganizationAccess(db: Database.Database, actorId: string, organizationId: string): void {
  const organization = db.prepare("SELECT status FROM organizations WHERE id=?").get(organizationId) as Row | undefined;
  if (!organization || organization.status !== "active") throw new OrganizationStoreError("ORGANIZATION_NOT_AVAILABLE", "The organization does not exist or is not active.");
  if (latestMembership(db, actorId, organizationId, null) !== "granted") throw new OrganizationStoreError("SCOPE_FORBIDDEN", "The authenticated principal is not an active member of this organization.");
}

export function assertScopeAccess(db: Database.Database, actorId: string, scope: PrincipalScope): void {
  const organization = db.prepare("SELECT status FROM organizations WHERE id=?").get(scope.organizationId) as Row | undefined;
  if (!organization || organization.status !== "active") throw new OrganizationStoreError("SCOPE_FORBIDDEN", "The requested organization is unavailable.");
  const venture = db.prepare("SELECT status FROM ventures WHERE id=? AND organization_id=?").get(scope.ventureId, scope.organizationId) as Row | undefined;
  if (!venture || venture.status !== "active") throw new OrganizationStoreError("SCOPE_FORBIDDEN", "The requested venture is unavailable in this organization.");
  const ventureMembership = latestMembership(db, actorId, scope.organizationId, scope.ventureId);
  const organizationMembership = latestMembership(db, actorId, scope.organizationId, null);
  if (ventureMembership === "revoked" || (ventureMembership !== "granted" && organizationMembership !== "granted")) {
    throw new OrganizationStoreError("SCOPE_FORBIDDEN", "The authenticated principal is not authorized for this venture.");
  }
}

export function resolveDefaultScope(db: Database.Database, actorId: string): PrincipalScope {
  const rows = db.prepare("SELECT v.organization_id, v.id AS venture_id FROM ventures v JOIN organizations o ON o.id=v.organization_id WHERE v.status='active' AND o.status='active' ORDER BY CASE WHEN v.id='sandbox' THEN 0 ELSE 1 END, v.created_at, v.id").all() as Row[];
  for (const row of rows) {
    const scope = { organizationId: String(row.organization_id), ventureId: String(row.venture_id) };
    try { assertScopeAccess(db, actorId, scope); return scope; }
    catch (error) { if (!(error instanceof OrganizationStoreError) || error.code !== "SCOPE_FORBIDDEN") throw error; }
  }
  throw new OrganizationStoreError("NO_ACCESSIBLE_VENTURE", "The authenticated identity has no active venture membership.");
}

export function createOrganization(db: Database.Database, inputValue: unknown, actor: FounderActor, now = new Date().toISOString()): OrganizationRecord {
  requireFounder(actor);
  const input = organizationCreateSchema.parse(inputValue);
  const id = randomUUID();
  const transaction = db.transaction(() => {
    try { db.prepare("INSERT INTO organizations(id,name,slug,status,created_by,created_at) VALUES(?,?,?,'active',?,?)").run(id, input.name, input.slug, actor.id, now); }
    catch (error) { if (error instanceof Error && error.message.includes("UNIQUE")) throw new OrganizationStoreError("ORGANIZATION_SLUG_EXISTS", "An organization with this slug already exists."); throw error; }
    createOrganizationWorkspaceRecord(db, { id, name: input.name, status: "active", createdBy: actor.id, createdAt: now });
    db.prepare("INSERT INTO scope_membership_events(id,actor_id,organization_id,venture_id,event_type,changed_by,reason,occurred_at) VALUES(?,?,?,NULL,'granted',?,?,?)").run(randomUUID(), actor.id, id, actor.id, "Organization creator ownership", now);
    recordInitialRoleIfAvailable(db, actor.id, id, "owner", "Organization creator ownership", now);
    return { id, name: input.name, slug: input.slug, status: "active" as const, createdBy: actor.id, createdAt: now };
  });
  return transaction();
}

export function createVenture(db: Database.Database, inputValue: unknown, actor: WorkspaceCreator, now = new Date().toISOString()): VentureRecord {
  const input = ventureCreateSchema.parse(inputValue);
  const id = randomUUID();
  const transaction = db.transaction(() => {
    assertOrganizationAccess(db, actor.id, input.organizationId);
    try { db.prepare("INSERT INTO ventures(id,organization_id,name,slug,status,created_by,created_at) VALUES(?,?,?,?,'active',?,?)").run(id, input.organizationId, input.name, input.slug, actor.id, now); }
    catch (error) { if (error instanceof Error && error.message.includes("UNIQUE")) throw new OrganizationStoreError("VENTURE_SLUG_EXISTS", "A venture with this slug already exists in this organization."); throw error; }
    return { id, organizationId: input.organizationId, name: input.name, slug: input.slug, status: "active" as const, createdBy: actor.id, createdAt: now };
  });
  return transaction();
}

export function setScopeMembership(db: Database.Database, input: { actorId: string; organizationId: string; ventureId?: string; state: MembershipState; reason: string }, actor: FounderActor): void {
  requireFounder(actor);
  if (input.actorId === actor.id && input.state === "revoked") throw new OrganizationStoreError("FOUNDER_OWNERSHIP_REQUIRED", "The local founder ownership membership cannot be revoked through the runtime.");

  const transaction = db.transaction(() => {
    const organization = db.prepare("SELECT 1 FROM organizations WHERE id=? AND status='active'").get(input.organizationId);
    if (!organization) throw new OrganizationStoreError("ORGANIZATION_NOT_AVAILABLE", "The organization does not exist or is not active.");
    if (input.ventureId) {
      const venture = db.prepare("SELECT 1 FROM ventures WHERE id=? AND organization_id=? AND status='active'").get(input.ventureId, input.organizationId);
      if (!venture) throw new OrganizationStoreError("VENTURE_NOT_AVAILABLE", "The venture does not exist in this organization or is not active.");
    }

    if (input.state === "granted" && input.actorId.startsWith("human:")) {
      const identity = db.prepare(`
        SELECT identity.id,
          (SELECT status FROM identity_status_events
            WHERE identity_id=identity.id ORDER BY sequence DESC LIMIT 1) AS status
        FROM human_identities AS identity
        WHERE identity.id=?
      `).get(input.actorId) as Row | undefined;
      if (!identity || identity.status !== "active") {
        throw new OrganizationStoreError("IDENTITY_NOT_ACTIVE", "Only an active identity can receive workspace membership.");
      }
    }

    const now = new Date().toISOString();
    db.prepare("INSERT INTO scope_membership_events(id,actor_id,organization_id,venture_id,event_type,changed_by,reason,occurred_at) VALUES(?,?,?,?,?,?,?,?)")
      .run(randomUUID(), input.actorId, input.organizationId, input.ventureId ?? null, input.state, actor.id, input.reason, now);
    const currentRole = getWorkspaceRole(db, input.actorId, input.organizationId);
    if (input.state === "granted") {
      if (input.actorId.startsWith("human:") && !currentRole) {
        recordWorkspaceRole(db, {
          actorId: input.actorId,
          organizationId: input.organizationId,
          role: "member",
          state: "granted",
          changedBy: actor.id,
          reason: "Initial role for granted membership",
          occurredAt: now
        });
      } else if (currentRole) {
        // Existing role is preserved when another scope is granted.
        recordOrganizationWorkspaceMembership(db, {
          actorId: input.actorId,
          organizationId: input.organizationId,
          role: currentRole,
          state: "granted",
          changedBy: actor.id,
          reason: input.reason,
          occurredAt: now
        });
      } else {
        // Agent and local-founder principals do not have human identity-status
        // rows; preserve their existing membership bootstrap behavior.
        recordInitialRoleIfAvailable(
          db,
          input.actorId,
          input.organizationId,
          "member",
          "Initial role for granted membership",
          now,
          actor.id
        );
      }
    } else {
      const remainingMembership = db.prepare(`
        SELECT 1 FROM (
          SELECT venture_id, event_type,
            ROW_NUMBER() OVER (PARTITION BY venture_id ORDER BY sequence DESC) AS position
          FROM scope_membership_events
          WHERE actor_id=? AND organization_id=?
        )
        WHERE position=1 AND event_type='granted'
        LIMIT 1
      `).get(input.actorId, input.organizationId);
      if (!remainingMembership && currentRole) {
        recordWorkspaceRole(db, {
          actorId: input.actorId,
          organizationId: input.organizationId,
          role: currentRole,
          state: "revoked",
          changedBy: actor.id,
          reason: input.reason,
          occurredAt: now
        });
      } else if (remainingMembership && currentRole) {
        recordOrganizationWorkspaceMembership(db, {
          actorId: input.actorId,
          organizationId: input.organizationId,
          role: currentRole,
          state: "granted",
          changedBy: actor.id,
          reason: input.reason,
          occurredAt: now
        });
      } else {
        const latestRole = db.prepare(
          "SELECT role FROM workspace_role_events WHERE actor_id=? AND organization_id=? ORDER BY sequence DESC LIMIT 1"
        ).get(input.actorId, input.organizationId) as Row | undefined;
        if (latestRole) {
          recordOrganizationWorkspaceMembership(db, {
            actorId: input.actorId,
            organizationId: input.organizationId,
            role: String(latestRole.role) as "owner" | "administrator" | "manager" | "member" | "guest",
            state: "revoked",
            changedBy: actor.id,
            reason: input.reason,
            occurredAt: now
          });
        }
      }
    }
  });
  transaction();
}

export function listAccessibleScopes(db: Database.Database, actorId: string): PrincipalScope[] {
  const rows = db.prepare("SELECT v.organization_id, v.id AS venture_id FROM ventures v JOIN organizations o ON o.id=v.organization_id WHERE v.status='active' AND o.status='active' ORDER BY v.created_at, v.id").all() as Row[];
  return rows.flatMap(row => {
    const scope = { organizationId: String(row.organization_id), ventureId: String(row.venture_id) };
    try { assertScopeAccess(db, actorId, scope); return [scope]; }
    catch (error) { if (error instanceof OrganizationStoreError && error.code === "SCOPE_FORBIDDEN") return []; throw error; }
  });
}

export function listAccessibleScopeDetails(db: Database.Database, actorId: string) {
  const scopes = listAccessibleScopes(db, actorId);
  const getDetails = db.prepare("SELECT o.name AS organization_name, o.slug AS organization_slug, v.name AS venture_name, v.slug AS venture_slug FROM ventures v JOIN organizations o ON o.id=v.organization_id WHERE v.id=? AND v.organization_id=?");
  return scopes.map(scope => {
    const row = getDetails.get(scope.ventureId, scope.organizationId) as Row;
    return {
      ...scope,
      organizationName: String(row.organization_name),
      organizationSlug: String(row.organization_slug),
      ventureName: String(row.venture_name),
      ventureSlug: String(row.venture_slug)
    };
  });
}

export function createWorkspaceWithVenture(db: Database.Database, inputValue: unknown, actor: WorkspaceCreator, now = new Date().toISOString()): { organization: OrganizationRecord; venture: VentureRecord } {
  const input = workspaceCreateSchema.parse(inputValue);
  const organizationId = randomUUID();
  const ventureId = randomUUID();
  const transaction = db.transaction(() => {
    try {
      db.prepare("INSERT INTO organizations(id,name,slug,status,created_by,created_at) VALUES(?,?,?,'active',?,?)")
        .run(organizationId, input.name, input.slug, actor.id, now);
      createOrganizationWorkspaceRecord(db, { id: organizationId, name: input.name, status: "active", createdBy: actor.id, createdAt: now });
    } catch (error) {
      if (error instanceof Error && error.message.includes("UNIQUE")) throw new OrganizationStoreError("ORGANIZATION_SLUG_EXISTS", "A workspace with this slug already exists.");
      throw error;
    }
    db.prepare("INSERT INTO scope_membership_events(id,actor_id,organization_id,venture_id,event_type,changed_by,reason,occurred_at) VALUES(?,?,?,NULL,'granted',?,?,?)")
      .run(randomUUID(), actor.id, organizationId, actor.id, "Workspace creator ownership", now);
    try {
      db.prepare("INSERT INTO ventures(id,organization_id,name,slug,status,created_by,created_at) VALUES(?,?,?,?,'active',?,?)")
        .run(ventureId, organizationId, input.initialVenture.name, input.initialVenture.slug, actor.id, now);
    } catch (error) {
      if (error instanceof Error && error.message.includes("UNIQUE")) throw new OrganizationStoreError("VENTURE_SLUG_EXISTS", "The initial venture slug already exists in this workspace.");
      throw error;
    }
    recordInitialRoleIfAvailable(db, actor.id, organizationId, "owner", "Workspace creator ownership", now);
    return {
      organization: { id: organizationId, name: input.name, slug: input.slug, status: "active" as const, createdBy: actor.id, createdAt: now },
      venture: { id: ventureId, organizationId, name: input.initialVenture.name, slug: input.initialVenture.slug, status: "active" as const, createdBy: actor.id, createdAt: now }
    };
  });
  return transaction();
}
