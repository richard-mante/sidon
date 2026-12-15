import { z, type ZodType } from "zod";
import Database from "better-sqlite3";
import { canonicalizeActionPayload } from "./action-payload.js";
import {
  beginToolInvocation,
  completeToolInvocation,
  getToolAuthorizationDetails,
  getToolInvocationReceipt,
  markToolInvocationUnknown
} from "./tool-invocation-broker.js";

export type ToolAdapterOutcome =
  | { outcome: "succeeded"; receipt: unknown; output?: unknown }
  | { outcome: "failed_no_effect"; receipt: unknown; errorCode: string };

export type ToolAdapter<Input = unknown> = {
  ref: string;
  version: string;
  idempotency: "required";
  inputSchema: ZodType<Input>;
  invoke(
    input: Input,
    context: { authorizationId: string; receiptId: string; idempotencyKey: string }
  ): Promise<ToolAdapterOutcome>;
};

export class ToolAdapterRegistryError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "ToolAdapterRegistryError";
  }
}

export class ToolAdapterRegistry {
  private readonly adapters = new Map<string, ToolAdapter<unknown>>();

  register<Input>(adapter: ToolAdapter<Input>): void {
    if (!adapter.ref.trim() || adapter.ref.length > 128 ||
        !adapter.version.trim() || adapter.version.length > 64) {
      throw new ToolAdapterRegistryError("INVALID_ADAPTER_IDENTITY", "Tool adapters require bounded references and versions.");
    }
    if (adapter.idempotency !== "required") {
      throw new ToolAdapterRegistryError("IDEMPOTENCY_REQUIRED", "Tool adapters must accept and enforce the broker's idempotency key.");
    }
    if (this.adapters.has(adapter.ref)) {
      throw new ToolAdapterRegistryError("ADAPTER_ALREADY_REGISTERED", `A tool adapter is already registered for "${adapter.ref}".`);
    }
    this.adapters.set(adapter.ref, adapter as ToolAdapter<unknown>);
  }

  resolve(ref: string): ToolAdapter<unknown> {
    const adapter = this.adapters.get(ref);
    if (!adapter) throw new ToolAdapterRegistryError("TOOL_ADAPTER_NOT_REGISTERED", `No trusted adapter is registered for "${ref}".`);
    return adapter;
  }

  list(): Array<{ ref: string; version: string; idempotency: "required" }> {
    return [...this.adapters.values()]
      .map(adapter => ({ ref: adapter.ref, version: adapter.version, idempotency: adapter.idempotency }))
      .sort((a, b) => a.ref.localeCompare(b.ref));
  }
}

const adapterOutcomeSchema = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("succeeded"), receipt: z.unknown(), output: z.unknown().optional() }).strict(),
  z.object({
    outcome: z.literal("failed_no_effect"),
    receipt: z.unknown(),
    errorCode: z.string().trim().min(1).max(128)
  }).strict()
]);

/**
 * Dispatches only after the broker has revalidated the authorization and
 * created a durable one-use receipt. Adapters must enforce the supplied
 * idempotency key at their own side-effect boundary.
 */
export async function dispatchAuthorizedToolInvocation(
  db: Database.Database,
  registry: ToolAdapterRegistry,
  input: {
    authorizationId: string;
    payload: unknown;
    idempotencyKey: string;
    now: string;
    workerId?: string;
    leaseToken?: string;
  }
): Promise<
  | { state: "denied"; decision: unknown }
  | { state: "replayed"; receipt: ReturnType<typeof getToolInvocationReceipt> }
  | { state: "succeeded"; receipt: ReturnType<typeof getToolInvocationReceipt>; output?: unknown }
  | { state: "failed" | "unknown"; receipt: ReturnType<typeof getToolInvocationReceipt> }
> {
  const authorization = getToolAuthorizationDetails(db, input.authorizationId);
  if (!authorization) throw new ToolAdapterRegistryError("AUTHORIZATION_NOT_FOUND", "The tool authorization record does not exist.");
  if (authorization.decision.outcome !== "allow") {
    return { state: "denied", decision: authorization.decision };
  }

  const adapter = registry.resolve(authorization.request.toolRef);
  if (adapter.version !== authorization.adapterVersion) {
    throw new ToolAdapterRegistryError("ADAPTER_VERSION_MISMATCH", "The registered adapter version differs from the version bound to the authorization.");
  }
  const parsed = adapter.inputSchema.safeParse(input.payload);
  if (!parsed.success) {
    throw new ToolAdapterRegistryError("ADAPTER_INPUT_INVALID", "The tool payload does not match the registered adapter input schema.");
  }
  if (canonicalizeActionPayload(parsed.data) !== canonicalizeActionPayload(input.payload)) {
    throw new ToolAdapterRegistryError("ADAPTER_INPUT_NORMALIZATION", "Adapter input schemas must validate without changing the authorized payload.");
  }

  const started = beginToolInvocation(db, {
    authorizationId: input.authorizationId,
    payload: input.payload,
    adapterRef: adapter.ref,
    adapterVersion: adapter.version,
    idempotencyKey: input.idempotencyKey,
    now: input.now,
    ...(input.workerId ? { workerId: input.workerId } : {}),
    ...(input.leaseToken ? { leaseToken: input.leaseToken } : {})
  });
  if (started.state === "denied") {
    return { state: "denied", decision: started.decision };
  }
  if (!started.dispatch || started.state !== "started") {
    return { state: "replayed", receipt: getToolInvocationReceipt(db, started.receiptId) };
  }

  try {
    const rawOutcome = await adapter.invoke(parsed.data, {
      authorizationId: input.authorizationId,
      receiptId: started.receiptId,
      idempotencyKey: started.idempotencyKey
    });
    const outcome = adapterOutcomeSchema.parse(rawOutcome);
    const completedAt = new Date().toISOString();
    completeToolInvocation(db, {
      receiptId: started.receiptId,
      outcome: outcome.outcome === "succeeded" ? "succeeded" : "failed",
      receipt: outcome.receipt,
      ...(outcome.outcome === "failed_no_effect" ? { errorCode: outcome.errorCode } : {}),
      actorId: `adapter:${adapter.ref}`,
      now: completedAt
    });
    if (outcome.outcome === "succeeded") {
      return {
        state: "succeeded",
        receipt: getToolInvocationReceipt(db, started.receiptId),
        ...(outcome.output !== undefined ? { output: outcome.output } : {})
      };
    }
    return {
      state: "failed",
      receipt: getToolInvocationReceipt(db, started.receiptId)
    };
  } catch {
    const now = new Date().toISOString();
    markToolInvocationUnknown(db, {
      receiptId: started.receiptId,
      actorId: `adapter:${adapter.ref}`,
      reason: "Adapter invocation threw; the external side-effect outcome is uncertain.",
      now
    });
    return { state: "unknown", receipt: getToolInvocationReceipt(db, started.receiptId) };
  }
}
