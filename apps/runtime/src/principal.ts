import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import type { PrincipalScope, TrustedIdentityRole } from "@sidon/contracts";
import { resolveDefaultScope } from "./organization-store.js";

export type RuntimeActorType = "founder" | TrustedIdentityRole;
export type RuntimePrincipal = Readonly<{
  actor: Readonly<{ type: RuntimeActorType; id: string }>;
  displayName: string;
  defaultScope: Readonly<PrincipalScope>;
  sessionId: string;
  sessionExpiresAt?: string;
}>;

/**
 * The founder principal exists only inside an authenticated native-host
 * connection. Additional trusted actors must resolve through a persisted,
 * expiring identity session.
 */
export function createFounderPrincipal(db: Database.Database): RuntimePrincipal {
  const actor = Object.freeze({ type: "founder" as const, id: "founder:local" as const });
  const defaultScope = Object.freeze(resolveDefaultScope(db, actor.id));
  return Object.freeze({ actor, displayName: "Founder", defaultScope, sessionId: randomUUID() });
}
