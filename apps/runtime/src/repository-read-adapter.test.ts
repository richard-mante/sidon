import assert from "node:assert/strict";
import test from "node:test";
import { ToolAdapterRegistry } from "./tool-adapter-registry.js";
import { registerRepositoryReadAdapter, repositoryReadInputSchema } from "./repository-read-adapter.js";
import type { RepositoryBrokerClient } from "./repository-broker-client.js";

test("repository read adapter binds the durable receipt ID and returns content transiently", async () => {
  let observed: Record<string, unknown> | undefined;
  const broker: RepositoryBrokerClient = {
    async readFile(input) {
      observed = input;
      return Buffer.from("export const safe = true;", "utf8");
    }
  };
  const registry = new ToolAdapterRegistry();
  registerRepositoryReadAdapter(registry, broker);
  const adapter = registry.resolve("repository.read");
  const input = repositoryReadInputSchema.parse({
    organizationId: "org",
    ventureId: "venture",
    projectId: "project",
    rootId: "root",
    rootVersion: 1,
    relativePath: "src/index.ts"
  });
  const result = await adapter.invoke(input, {
    authorizationId: "authorization-1",
    receiptId: "receipt-1",
    idempotencyKey: "idempotency-1"
  });
  assert.equal(observed?.invocationId, "receipt-1");
  assert.equal(observed?.relativePath, "src/index.ts");
  assert.equal(result.outcome, "succeeded");
  if (result.outcome !== "succeeded") throw new Error("Expected successful repository read.");
  assert.deepEqual(result.output, {
    relativePath: "src/index.ts",
    text: "export const safe = true;",
    bytesReturned: Buffer.byteLength("export const safe = true;")
  });
  assert.equal(JSON.stringify(result.receipt).includes("export const safe"), false);
});

test("repository read adapter rejects unknown fields and oversized requested files", () => {
  const base = {
    organizationId: "org",
    ventureId: "venture",
    projectId: "project",
    rootId: "root",
    rootVersion: 1,
    relativePath: "src/index.ts"
  };
  assert.equal(repositoryReadInputSchema.safeParse({ ...base, absolutePath: "/etc/passwd" }).success, false);
  assert.equal(repositoryReadInputSchema.safeParse({ ...base, maxBytes: 1024 * 1024 }).success, false);
});
