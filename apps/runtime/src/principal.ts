import type { IdentityRecord } from "@sidon/contracts";

/**
 * Authenticated identity and session only. Workspace/scope selection is request
 * context and must be resolved separately by discovery and authorization.
 */
export type RuntimePrincipal = Readonly<{
  actor: Readonly<{ type: "founder" | "human"; id: string }>;
  identity: Readonly<IdentityRecord>;
  sessionId: string;
}>;

export function createRuntimePrincipal(
  identity: IdentityRecord,
  sessionId: string
): RuntimePrincipal {
  const actor = Object.freeze({ type: identity.actorType, id: identity.id });
  return Object.freeze({ actor, identity: Object.freeze({ ...identity }), sessionId });
}
