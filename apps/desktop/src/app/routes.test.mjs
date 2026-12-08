import assert from "node:assert/strict";
import test from "node:test";
import { resolveNavigationCommand } from "./routes.ts";

test("resolves explicit navigation commands to registered destinations", () => {
  assert.deepEqual(resolveNavigationCommand("Open the Knowledge Universe"), { kind: "navigate", path: "/knowledge", label: "Knowledge" });
  assert.equal(resolveNavigationCommand("take me to the model hub")?.path, "/models");
  assert.equal(resolveNavigationCommand("go to operations workspace")?.path, "/operations");
  assert.equal(resolveNavigationCommand("return to SIDON")?.path, "/conversations");
  assert.equal(resolveNavigationCommand("show me the ventures")?.path, "/ventures");
});

test("does not treat arbitrary mentions or unsupported targets as navigation", () => {
  assert.equal(resolveNavigationCommand("Tell me about the agents"), null);
  assert.equal(resolveNavigationCommand("I need to open the knowledge base later"), null);
  assert.equal(resolveNavigationCommand("Open the engineering workspace"), null);
  assert.equal(resolveNavigationCommand("Open the terminal and run a command"), null);
});

test("normalizes punctuation and whitespace without accepting compound commands", () => {
  assert.equal(resolveNavigationCommand("  NAVIGATE   TO   approvals! ")?.path, "/approvals");
  assert.equal(resolveNavigationCommand("open Knowledge and then delete the old files"), null);
});
