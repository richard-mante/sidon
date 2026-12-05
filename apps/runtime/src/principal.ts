import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import type { PrincipalScope } from "@sidon/contracts";
import { resolveDefaultScope } from "./organization-store.js";

export type RuntimePrincipal = Readonly<{
  actor: Readonly<{ type: "founder"; id: "founder:local" }>;
  defaultScope: Readonly<PrincipalScope>;
  sessionId: string;
}>;

/**
 * Creates the founder principal only after the native-host launch capability
 * has been authenticated. Its default venture is resolved from persisted
 * membership records; request payloads never establish actor identity.
 */
export function createFounderPrincipal(db: Database.Database): RuntimePrincipal {
  const actor = Object.freeze({ type: "founder" as const, id: "founder:local" as const });
  const defaultScope = Object.freeze(resolveDefaultScope(db, actor.id));
  return Object.freeze({ actor, defaultScope, sessionId: randomUUID() });
}
