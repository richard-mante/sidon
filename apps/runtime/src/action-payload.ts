import { createHash, timingSafeEqual } from "node:crypto";

export const ACTION_PAYLOAD_DIGEST_VERSION = "sidon-json-c14n-v1";

const DEFAULT_MAX_PAYLOAD_BYTES = 1024 * 1024;
const MAX_PAYLOAD_DEPTH = 64;

export class ActionPayloadError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "ActionPayloadError";
  }
}

/**
 * Serializes JSON-compatible tool input deterministically.
 *
 * Object keys are sorted by UTF-16 code-unit order; array order is preserved.
 * Accessors, sparse arrays, custom prototypes, symbols, cycles and values that
 * JSON cannot represent are rejected instead of being silently discarded.
 */
export function canonicalizeActionPayload(
  value: unknown,
  maxBytes = DEFAULT_MAX_PAYLOAD_BYTES
): string {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) {
    throw new ActionPayloadError("INVALID_PAYLOAD_LIMIT", "The payload byte limit must be a positive safe integer.");
  }

  const ancestors = new WeakSet<object>();

  function serialize(current: unknown, depth: number): string {
    if (depth > MAX_PAYLOAD_DEPTH) {
      throw new ActionPayloadError("PAYLOAD_TOO_DEEP", "The action payload exceeds the maximum nesting depth.");
    }
    if (current === null) return "null";
    if (typeof current === "string") return JSON.stringify(current)!;
    if (typeof current === "boolean") return current ? "true" : "false";
    if (typeof current === "number") {
      if (!Number.isFinite(current)) {
        throw new ActionPayloadError("INVALID_PAYLOAD_NUMBER", "Action payload numbers must be finite.");
      }
      return Object.is(current, -0) ? "0" : JSON.stringify(current)!;
    }
    if (typeof current !== "object") {
      throw new ActionPayloadError("INVALID_PAYLOAD_VALUE", "Action payloads may contain only JSON values.");
    }

    if (ancestors.has(current)) {
      throw new ActionPayloadError("CYCLIC_PAYLOAD", "Circular references are not valid action payloads.");
    }
    ancestors.add(current);
    try {
      if (Array.isArray(current)) {
        if (Object.getOwnPropertySymbols(current).length > 0) {
          throw new ActionPayloadError("INVALID_PAYLOAD_ARRAY", "Arrays with symbol properties are not valid action payloads.");
        }
        const ownNames = Object.getOwnPropertyNames(current);
        if (ownNames.length !== current.length + 1 ||
            ownNames.some((name) => name !== "length" && !/^(0|[1-9]\\d*)$/.test(name))) {
          throw new ActionPayloadError("INVALID_PAYLOAD_ARRAY", "Arrays may contain only dense indexed elements.");
        }
        const entries: string[] = [];
        for (let index = 0; index < current.length; index += 1) {
          const descriptor = Object.getOwnPropertyDescriptor(current, String(index));
          if (!descriptor || !("value" in descriptor) || !descriptor.enumerable) {
            throw new ActionPayloadError("INVALID_PAYLOAD_ARRAY", "Sparse arrays and accessor elements are not valid action payloads.");
          }
          entries.push(serialize(descriptor.value, depth + 1));
        }
        return `[${entries.join(",")}]`;
      }

      const prototype = Object.getPrototypeOf(current);
      if (prototype !== Object.prototype && prototype !== null) {
        throw new ActionPayloadError("INVALID_PAYLOAD_OBJECT", "Action payload objects must have a plain or null prototype.");
      }
      if (Object.getOwnPropertySymbols(current).length > 0) {
        throw new ActionPayloadError("INVALID_PAYLOAD_OBJECT", "Objects with symbol properties are not valid action payloads.");
      }

      const keys = Object.getOwnPropertyNames(current).sort();
      const entries: string[] = [];
      for (const key of keys) {
        const descriptor = Object.getOwnPropertyDescriptor(current, key);
        if (!descriptor || !("value" in descriptor) || !descriptor.enumerable) {
          throw new ActionPayloadError("INVALID_PAYLOAD_OBJECT", "Object accessors and non-enumerable properties are not valid action payloads.");
        }
        entries.push(`${JSON.stringify(key)!}:${serialize(descriptor.value, depth + 1)}`);
      }
      return `{${entries.join(",")}}`;
    } finally {
      ancestors.delete(current);
    }
  }

  const canonical = serialize(value, 0);
  if (Buffer.byteLength(canonical, "utf8") > maxBytes) {
    throw new ActionPayloadError("PAYLOAD_TOO_LARGE", "The action payload exceeds the configured byte limit.");
  }
  return canonical;
}

/** Computes the SHA-256 digest used to bind approvals and receipts to exact tool input. */
export function createActionPayloadDigest(value: unknown, maxBytes = DEFAULT_MAX_PAYLOAD_BYTES): string {
  return createHash("sha256")
    .update(`${ACTION_PAYLOAD_DIGEST_VERSION}\\0${canonicalizeActionPayload(value, maxBytes)}`, "utf8")
    .digest("hex");
}


/** Verifies a caller-supplied approval digest against the actual payload bytes. */
export function assertActionPayloadDigest(value: unknown, expectedDigest: string): string {
  if (!/^[a-f0-9]{64}$/i.test(expectedDigest)) {
    throw new ActionPayloadError("INVALID_EXPECTED_DIGEST", "The expected action payload digest must be a 64-character SHA-256 hex string.");
  }
  const actualDigest = createActionPayloadDigest(value);
  const expected = Buffer.from(expectedDigest, "hex");
  const actual = Buffer.from(actualDigest, "hex");
  if (!timingSafeEqual(actual, expected)) {
    throw new ActionPayloadError("ACTION_PAYLOAD_DIGEST_MISMATCH", "The supplied digest does not match the exact action payload.");
  }
  return actualDigest;
}
