import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import type { WorkspaceOwnerTransferRecord } from "@sidon/contracts";
import { getWorkspaceRole, recordWorkspaceRole } from "./workspace-authorization.js";

type Row = Record<string, unknown>;
type TransferStatus = "pending" | "accepted" | "cancelled" | "expired";

export class WorkspaceOwnerTransferError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "WorkspaceOwnerTransferError";
  }
}

function latestStatus(db: Database.Database, transferId: string): TransferStatus {
  const row = db.prepare("SELECT event_type FROM workspace_owner_transfer_events WHERE transfer_id=? ORDER BY sequence DESC LIMIT 1")
    .get(transferId) as Row | undefined;
  return row ? String(row.event_type) as TransferStatus : "pending";
}

function assertActiveIdentity(
  db: Database.Database,
  actorId: string,
  errorCode = "OWNER_TRANSFER_ACCOUNT_INACTIVE"
): void {
  const active = db.prepare(`
    SELECT identity.id FROM human_identities AS identity
    JOIN identity_status_events AS status ON status.identity_id=identity.id
    WHERE identity.id=?
      AND status.sequence=(
        SELECT MAX(latest.sequence) FROM identity_status_events AS latest
        WHERE latest.identity_id=identity.id
      )
      AND status.status='active'
  `).get(actorId);
  if (!active) {
    throw new WorkspaceOwnerTransferError(errorCode, "The account is not active and cannot participate in an ownership transfer.");
  }
}

function assertActiveWorkspace(db: Database.Database, organizationId: string): void {
  const active = db.prepare("SELECT 1 FROM organizations WHERE id=? AND status='active'").get(organizationId);
  if (!active) {
    throw new WorkspaceOwnerTransferError("WORKSPACE_UNAVAILABLE", "The workspace is not available for ownership changes.");
  }
}

function hasActiveWorkspaceMembership(db: Database.Database, actorId: string, organizationId: string): boolean {
  return Boolean(db.prepare(`
    SELECT 1 FROM scope_membership_events AS event
    WHERE event.actor_id=? AND event.organization_id=?
      AND event.sequence=(
        SELECT MAX(latest.sequence) FROM scope_membership_events AS latest
        WHERE latest.actor_id=event.actor_id
          AND latest.organization_id=event.organization_id
          AND latest.venture_id IS event.venture_id
      )
      AND event.event_type='granted'
    LIMIT 1
  `).get(actorId, organizationId));
}

function toRecord(db: Database.Database, row: Row, now: Date): WorkspaceOwnerTransferRecord {
  const identity = db.prepare("SELECT id,display_name FROM human_identities WHERE id IN (?,?)")
    .all(String(row.from_actor_id), String(row.to_actor_id)) as Row[];
  const names = new Map(identity.map(item => [String(item.id), String(item.display_name)]));
  const status = latestStatus(db, String(row.id));
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    fromActorId: String(row.from_actor_id),
    fromDisplayName: names.get(String(row.from_actor_id)) ?? "Former account",
    toActorId: String(row.to_actor_id),
    toDisplayName: names.get(String(row.to_actor_id)) ?? "Workspace member",
    expiresAt: String(row.expires_at),
    createdAt: String(row.created_at),
    status: status === "pending" && Date.parse(String(row.expires_at)) <= now.getTime() ? "expired" : status
  };
}

export function initializeWorkspaceOwnerTransfers(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS workspace_owner_transfers (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id),
      from_actor_id TEXT NOT NULL,
      to_actor_id TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS workspace_owner_transfers_org_idx
      ON workspace_owner_transfers(organization_id, created_at DESC);
    CREATE TABLE IF NOT EXISTS workspace_owner_transfer_events (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      transfer_id TEXT NOT NULL REFERENCES workspace_owner_transfers(id),
      event_type TEXT NOT NULL CHECK(event_type IN ('accepted','cancelled')),
      actor_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      occurred_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS workspace_owner_transfer_events_latest_idx
      ON workspace_owner_transfer_events(transfer_id, sequence DESC);
    CREATE TRIGGER IF NOT EXISTS workspace_owner_transfers_no_update
      BEFORE UPDATE ON workspace_owner_transfers BEGIN
      SELECT RAISE(ABORT, 'workspace owner transfer requests are immutable');
    END;
    CREATE TRIGGER IF NOT EXISTS workspace_owner_transfers_no_delete
      BEFORE DELETE ON workspace_owner_transfers BEGIN
      SELECT RAISE(ABORT, 'workspace owner transfer requests are immutable');
    END;
    CREATE TRIGGER IF NOT EXISTS workspace_owner_transfer_events_no_update
      BEFORE UPDATE ON workspace_owner_transfer_events BEGIN
      SELECT RAISE(ABORT, 'workspace owner transfer history is append-only');
    END;
    CREATE TRIGGER IF NOT EXISTS workspace_owner_transfer_events_no_delete
      BEFORE DELETE ON workspace_owner_transfer_events BEGIN
      SELECT RAISE(ABORT, 'workspace owner transfer history is append-only');
    END;
  `);
}

export function createWorkspaceOwnerTransfer(
  db: Database.Database,
  input: { targetActorId: string; scope: { organizationId: string }; expiresInHours: number },
  fromActorId: string,
  now = new Date()
): WorkspaceOwnerTransferRecord {
  const transaction = db.transaction(() => {
    assertActiveWorkspace(db, input.scope.organizationId);
    assertActiveIdentity(db, fromActorId);
    if (getWorkspaceRole(db, fromActorId, input.scope.organizationId) !== "owner" ||
        !hasActiveWorkspaceMembership(db, fromActorId, input.scope.organizationId)) {
      throw new WorkspaceOwnerTransferError("WORKSPACE_OWNER_REQUIRED", "Only an active workspace owner can initiate an ownership transfer.");
    }
    if (input.targetActorId === fromActorId) {
      throw new WorkspaceOwnerTransferError("OWNER_TRANSFER_SELF_FORBIDDEN", "Choose another active workspace member to receive ownership.");
    }
    const targetRole = getWorkspaceRole(db, input.targetActorId, input.scope.organizationId);
    if (!targetRole) {
      throw new WorkspaceOwnerTransferError("OWNER_TRANSFER_TARGET_NOT_MEMBER", "The new owner must already be an active workspace member.");
    }
    if (targetRole === "owner") {
      throw new WorkspaceOwnerTransferError("OWNER_TRANSFER_TARGET_ALREADY_OWNER", "The selected member is already a workspace owner.");
    }
    assertActiveIdentity(db, input.targetActorId, "OWNER_TRANSFER_TARGET_INACTIVE");
    const pending = db.prepare(`
      SELECT transfer.id FROM workspace_owner_transfers AS transfer
      WHERE transfer.organization_id=? AND transfer.from_actor_id=?
        AND transfer.expires_at>? AND NOT EXISTS (
          SELECT 1 FROM workspace_owner_transfer_events AS event
          WHERE event.transfer_id=transfer.id
        )
    `).get(input.scope.organizationId, fromActorId, now.toISOString());
    if (pending) {
      throw new WorkspaceOwnerTransferError("OWNER_TRANSFER_ALREADY_PENDING", "You already have a pending ownership transfer for this workspace.");
    }
    const id = randomUUID();
    const createdAt = now.toISOString();
    const expiresAt = new Date(now.getTime() + input.expiresInHours * 60 * 60 * 1000).toISOString();
    db.prepare("INSERT INTO workspace_owner_transfers(id,organization_id,from_actor_id,to_actor_id,expires_at,created_at) VALUES(?,?,?,?,?,?)")
      .run(id, input.scope.organizationId, fromActorId, input.targetActorId, expiresAt, createdAt);
    const row = db.prepare("SELECT * FROM workspace_owner_transfers WHERE id=?").get(id) as Row;
    return toRecord(db, row, now);
  });
  return transaction();
}

export function listWorkspaceOwnerTransfers(
  db: Database.Database,
  organizationId: string,
  actorId: string,
  now = new Date()
): WorkspaceOwnerTransferRecord[] {
  const rows = db.prepare(`
    SELECT * FROM workspace_owner_transfers
    WHERE organization_id=? AND (from_actor_id=? OR to_actor_id=?)
    ORDER BY created_at DESC,id
  `).all(organizationId, actorId, actorId) as Row[];
  return rows.map(row => toRecord(db, row, now));
}

export function acceptWorkspaceOwnerTransfer(
  db: Database.Database,
  transferId: string,
  actorId: string,
  now = new Date()
): WorkspaceOwnerTransferRecord {
  const transaction = db.transaction(() => {
    const row = db.prepare("SELECT * FROM workspace_owner_transfers WHERE id=?").get(transferId) as Row | undefined;
    if (!row) throw new WorkspaceOwnerTransferError("OWNER_TRANSFER_NOT_FOUND", "The ownership transfer does not exist.");
    if (String(row.to_actor_id) !== actorId) {
      throw new WorkspaceOwnerTransferError("OWNER_TRANSFER_RECIPIENT_ONLY", "Only the nominated member can accept this ownership transfer.");
    }
    assertActiveWorkspace(db, String(row.organization_id));
    assertActiveIdentity(db, String(row.from_actor_id));
    assertActiveIdentity(db, actorId, "OWNER_TRANSFER_TARGET_INACTIVE");
    if (latestStatus(db, transferId) !== "pending") {
      throw new WorkspaceOwnerTransferError("OWNER_TRANSFER_NOT_PENDING", "This ownership transfer has already been completed or cancelled.");
    }
    if (Date.parse(String(row.expires_at)) <= now.getTime()) {
      throw new WorkspaceOwnerTransferError("OWNER_TRANSFER_EXPIRED", "This ownership transfer has expired.");
    }
    if (getWorkspaceRole(db, String(row.from_actor_id), String(row.organization_id)) !== "owner" ||
        !hasActiveWorkspaceMembership(db, String(row.from_actor_id), String(row.organization_id))) {
      throw new WorkspaceOwnerTransferError("OWNER_TRANSFER_INITIATOR_NO_LONGER_OWNER", "The initiating owner no longer owns this workspace. Start a new transfer.");
    }
    if (!getWorkspaceRole(db, actorId, String(row.organization_id)) ||
        !hasActiveWorkspaceMembership(db, actorId, String(row.organization_id))) {
      throw new WorkspaceOwnerTransferError("OWNER_TRANSFER_TARGET_NOT_MEMBER", "You must remain an active workspace member to accept ownership.");
    }
    const occurredAt = now.toISOString();
    // Promote the recipient first, then demote the initiating owner. This keeps
    // at least one active owner throughout the transaction.
    recordWorkspaceRole(db, {
      actorId,
      organizationId: String(row.organization_id),
      role: "owner",
      state: "granted",
      changedBy: actorId,
      reason: `Accepted ownership transfer ${transferId}`,
      occurredAt
    });
    recordWorkspaceRole(db, {
      actorId: String(row.from_actor_id),
      organizationId: String(row.organization_id),
      role: "administrator",
      state: "granted",
      changedBy: actorId,
      reason: `Ownership transferred to ${actorId}`,
      occurredAt
    });
    db.prepare("INSERT INTO workspace_owner_transfer_events(id,transfer_id,event_type,actor_id,reason,occurred_at) VALUES(?,?,'accepted',?,'Ownership transfer accepted by nominated member',?)")
      .run(randomUUID(), transferId, actorId, occurredAt);
    return toRecord(db, row, now);
  });
  return transaction();
}

export function cancelWorkspaceOwnerTransfer(
  db: Database.Database,
  transferId: string,
  organizationId: string,
  actorId: string,
  reason: string,
  now = new Date()
): void {
  const transaction = db.transaction(() => {
    const row = db.prepare("SELECT * FROM workspace_owner_transfers WHERE id=? AND organization_id=?")
      .get(transferId, organizationId) as Row | undefined;
    if (!row) throw new WorkspaceOwnerTransferError("OWNER_TRANSFER_NOT_FOUND", "The ownership transfer does not exist.");
    assertActiveWorkspace(db, organizationId);
    assertActiveIdentity(db, actorId);
    if (String(row.from_actor_id) !== actorId || getWorkspaceRole(db, actorId, organizationId) !== "owner" ||
        !hasActiveWorkspaceMembership(db, actorId, organizationId)) {
      throw new WorkspaceOwnerTransferError("OWNER_TRANSFER_INITIATOR_ONLY", "Only the initiating owner may cancel this transfer.");
    }
    if (latestStatus(db, transferId) !== "pending") {
      throw new WorkspaceOwnerTransferError("OWNER_TRANSFER_NOT_PENDING", "Only a pending ownership transfer can be cancelled.");
    }
    if (Date.parse(String(row.expires_at)) <= now.getTime()) {
      throw new WorkspaceOwnerTransferError("OWNER_TRANSFER_EXPIRED", "This ownership transfer has expired.");
    }
    db.prepare("INSERT INTO workspace_owner_transfer_events(id,transfer_id,event_type,actor_id,reason,occurred_at) VALUES(?,?,'cancelled',?,?,?)")
      .run(randomUUID(), transferId, actorId, reason, now.toISOString());
  });
  transaction();
}
