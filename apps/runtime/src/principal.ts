import { randomUUID } from "node:crypto";

export type RuntimePrincipal = Readonly<{
  actor: Readonly<{ type: "founder"; id: "founder:local" }>;
  scope: Readonly<{ organizationId: "founder"; ventureId: "sandbox" }>;
  sessionId: string;
}>;

/**
 * Creates the founder principal only after the native-host launch capability
 * has been authenticated. No actor or scope claims are read from IPC payloads.
 *
 * This is the single-founder Phase 0 identity. Multi-founder accounts,
 * organization membership and selectable venture scopes require the next
 * identity/organization registry slice; this must not be mistaken for OS-user
 * authentication or multi-tenant authorization.
 */
export function createFounderPrincipal(): RuntimePrincipal {
  return Object.freeze({
    actor: Object.freeze({ type: "founder" as const, id: "founder:local" as const }),
    scope: Object.freeze({ organizationId: "founder" as const, ventureId: "sandbox" as const }),
    sessionId: randomUUID()
  });
}
