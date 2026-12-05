import Database from "better-sqlite3";
import type { IdentityRecord, PrincipalScope } from "@sidon/contracts";
import { resolveDefaultScope } from "./organization-store.js";

export type RuntimePrincipal = Readonly<{
  actor: Readonly<{ type: "founder" | "human"; id: string }>;
  identity: Readonly<IdentityRecord>;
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
  return Object.freeze({ actor, identity: Object.freeze({ ...identity }), defaultScope, sessionId });
}
