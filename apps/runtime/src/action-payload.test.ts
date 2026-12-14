import assert from "node:assert/strict";
import test from "node:test";
import {
  ActionPayloadError,
  assertActionPayloadDigest,
  canonicalizeActionPayload,
  createActionPayloadDigest
} from "./action-payload.js";

test("canonical payload serialization is independent of object insertion order", () => {
  const first = { z: 1, nested: { beta: true, alpha: "value" }, a: [3, 2, 1] };
  const second = { a: [3, 2, 1], nested: { alpha: "value", beta: true }, z: 1 };
  assert.equal(canonicalizeActionPayload(first), canonicalizeActionPayload(second));
  assert.equal(createActionPayloadDigest(first), createActionPayloadDigest(second));
});

test("canonical payload serialization preserves array order and distinguishes changed values", () => {
  assert.notEqual(createActionPayloadDigest({ ids: ["a", "b"] }), createActionPayloadDigest({ ids: ["b", "a"] }));
  assert.notEqual(createActionPayloadDigest({ amount: 1 }), createActionPayloadDigest({ amount: 2 }));
});

test("canonical payload serialization uses stable JSON representations for primitive edge cases", () => {
  assert.equal(canonicalizeActionPayload({ negativeZero: -0, empty: null }), '{"empty":null,"negativeZero":0}');
});

test("rejects values JSON would silently omit or coerce", () => {
  const invalidValues: unknown[] = [
    undefined,
    () => "not JSON",
    Symbol("not JSON"),
    1n,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    new Date("2026-01-01T00:00:00.000Z")
  ];
  for (const value of invalidValues) {
    assert.throws(() => canonicalizeActionPayload(value), ActionPayloadError);
  }
});

test("rejects cycles, sparse arrays, accessors, symbols and non-plain objects", () => {
  const cyclic: Record<string, unknown> = {};
  cyclic.self = cyclic;
  assert.throws(() => canonicalizeActionPayload(cyclic), { code: "CYCLIC_PAYLOAD" });

  const sparse = new Array(2);
  assert.throws(() => canonicalizeActionPayload(sparse), { code: "INVALID_PAYLOAD_ARRAY" });

  const accessor = Object.defineProperty({}, "secret", { enumerable: true, get: () => "unsafe" });
  assert.throws(() => canonicalizeActionPayload(accessor), { code: "INVALID_PAYLOAD_OBJECT" });

  const symbolKey = { [Symbol("hidden")]: "value" };
  assert.throws(() => canonicalizeActionPayload(symbolKey), { code: "INVALID_PAYLOAD_OBJECT" });

  assert.throws(() => canonicalizeActionPayload(Object.create({ inherited: true })), { code: "INVALID_PAYLOAD_OBJECT" });
});

test("enforces nesting depth and UTF-8 byte limits", () => {
  assert.throws(() => canonicalizeActionPayload({ text: "é" }, 10), { code: "PAYLOAD_TOO_LARGE" });
  let nested: unknown = "leaf";
  for (let index = 0; index < 66; index += 1) nested = { nested };
  assert.throws(() => canonicalizeActionPayload(nested), { code: "PAYLOAD_TOO_DEEP" });
});

test("rejects invalid byte limits", () => {
  assert.throws(() => canonicalizeActionPayload({}, 0), { code: "INVALID_PAYLOAD_LIMIT" });
});


test("verifies the exact payload digest and rejects mismatches", () => {
  const payload = { command: "inspect", paths: ["src", "docs"] };
  const digest = createActionPayloadDigest(payload);
  assert.equal(assertActionPayloadDigest({ paths: ["src", "docs"], command: "inspect" }, digest), digest);
  assert.throws(
    () => assertActionPayloadDigest({ command: "inspect", paths: ["docs", "src"] }, digest),
    { code: "ACTION_PAYLOAD_DIGEST_MISMATCH" }
  );
  assert.throws(
    () => assertActionPayloadDigest(payload, "not-a-digest"),
    { code: "INVALID_EXPECTED_DIGEST" }
  );
});


test("accepts dense arrays with multi-digit indices", () => {
  const values = Array.from({ length: 12 }, (_, index) => index);
  assert.equal(canonicalizeActionPayload(values), "[0,1,2,3,4,5,6,7,8,9,10,11]");
});
