import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import type { IdentityRecord, PrincipalScope } from "@sidon/contracts";
import { resolveDefaultScope } from "./organization-store.js";

export type RuntimePrincipal = Readonly<{
  actor: Readonly<{ type: "founder" | "human"; id: string }>;
  defaultScope: Readonly<PrincipalScope>;
  sessionId: string;
}>;

export function createRuntimePrincipal(
  db: Database.Database,
  identity: IdentityRecord,
  sessionId: string
): RuntimePrincipal {
  const actor = Object.freeze({ type: identity.actorType, id: identity.id });
  const defaultScope = Object.freeze(resolveDefaultScope(db, identity.id));
  return Object.freeze({ actor, defaultScope, sessionId });
}

export function createLegacyFounderPrincipal(db: Database.Database): RuntimePrincipal {
  const identity: IdentityRecord = {
    id: "founder:local",
    displayName: "Local Founder",
    email: "local@sidon.invalid",
    actorType: "founder",
    status: "active",
    createdAt: new Date().toISOString()
  };
  return createRuntimePrincipal(db, identity, randomUUID());
}
