import assert from "node:assert/strict";
import test from "node:test";
import { ToolAdapterRegistry } from "./tool-adapter-registry.js";
import { registerRepositoryInventoryAdapter, repositoryInventoryInputSchema } from "./repository-inventory-adapter.js";
import type { RepositoryBrokerClient } from "./repository-broker-client.js";

test("repository inventory adapter binds the durable receipt and returns only filtered paths transiently", async () => {
  let observed: Record<string, unknown> | undefined;
  const broker: RepositoryBrokerClient = {
    async readFile() { throw new Error("inventory must not read file content"); },
    async inventory(input) {
      observed = input;
      return { relativePaths: ["README.md", "src/main.ts"], truncated: false };
    }
  };
  const registry = new ToolAdapterRegistry();
  registerRepositoryInventoryAdapter(registry, broker);
  const adapter = registry.resolve("repository.inventory");
  const input = repositoryInventoryInputSchema.parse({
    organizationId: "org",
    ventureId: "venture",
    projectId: "project",
    rootId: "root",
    rootVersion: 1
  });
  const result = await adapter.invoke(input, {
    authorizationId: "authorization-1",
    receiptId: "receipt-1",
    idempotencyKey: "idempotency-1"
  });
  assert.equal(observed?.invocationId, "receipt-1");
  assert.equal(observed?.maxDepth, 8);
  assert.equal(observed?.maxEntries, 5000);
  assert.equal(result.outcome, "succeeded");
  if (result.outcome !== "succeeded") throw new Error("Expected successful inventory.");
  assert.deepEqual(result.output, {
    relativePaths: ["README.md", "src/main.ts"],
    fileCount: 2,
    truncated: false
  });
  assert.equal(JSON.stringify(result.receipt).includes("README.md"), false);
});

test("repository inventory adapter enforces the native traversal limits", () => {
  const base = {
    organizationId: "org",
    ventureId: "venture",
    projectId: "project",
    rootId: "root",
    rootVersion: 1
  };
  assert.equal(repositoryInventoryInputSchema.safeParse({ ...base, maxDepth: 9 }).success, false);
  assert.equal(repositoryInventoryInputSchema.safeParse({ ...base, maxEntries: 5001 }).success, false);
  assert.equal(repositoryInventoryInputSchema.safeParse({ ...base, extra: true }).success, false);
});
