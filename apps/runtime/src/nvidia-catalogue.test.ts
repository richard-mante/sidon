import assert from "node:assert/strict";
import test from "node:test";
import { nvidiaFreeEndpoints } from "@sidon/contracts";

test("NVIDIA catalogue loads with valid HTTPS documentation references", () => {
  assert.ok(nvidiaFreeEndpoints.length > 0);
  for (const model of nvidiaFreeEndpoints) {
    if (model.apiReferenceUrl) {
      const reference = new URL(model.apiReferenceUrl);
      assert.equal(reference.protocol, "https:", `${model.id} must use HTTPS documentation`);
    }
  }
});

test("NVIDIA catalogue does not contain duplicate model identifiers", () => {
  const ids = nvidiaFreeEndpoints.map(model => model.id);
  assert.equal(new Set(ids).size, ids.length);
});
