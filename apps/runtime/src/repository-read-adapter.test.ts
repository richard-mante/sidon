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
    },
    async inventory() { return { relativePaths: [], truncated: false }; }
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

test("repository read adapter applies bounded multi-file output and per-call deadlines", async () => {
  const observed: string[] = [];
  const broker: RepositoryBrokerClient = {
    async readFile(input) {
      observed.push(input.relativePath);
      assert.ok((input.timeoutMs ?? 0) > 0 && (input.timeoutMs ?? 0) <= 10_000);
      return Buffer.from(`content:${input.relativePath}`, "utf8");
    },
    async inventory() { return { relativePaths: [], truncated: false }; }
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
    relativePaths: ["src/a.ts", "src/b.ts"]
  });
  const result = await adapter.invoke(input, {
    authorizationId: "authorization-2",
    receiptId: "receipt-2",
    idempotencyKey: "idempotency-2"
  });
  assert.deepEqual(observed, ["src/a.ts", "src/b.ts"]);
  assert.equal(result.outcome, "succeeded");
  if (result.outcome !== "succeeded") throw new Error("Expected successful multi-file inspection.");
  assert.deepEqual(result.output, {
    files: [
      { relativePath: "src/a.ts", text: "content:src/a.ts", bytesReturned: Buffer.byteLength("content:src/a.ts") },
      { relativePath: "src/b.ts", text: "content:src/b.ts", bytesReturned: Buffer.byteLength("content:src/b.ts") }
    ],
    fileCount: 2,
    totalBytes: Buffer.byteLength("content:src/a.ts") + Buffer.byteLength("content:src/b.ts")
  });
  assert.equal(JSON.stringify(result.receipt).includes("content:src"), false);
});

test("repository read adapter stops when aggregate bytes exceed the batch budget", async () => {
  let reads = 0;
  const broker: RepositoryBrokerClient = {
    async readFile() {
      reads += 1;
      return Buffer.alloc(256 * 1024, 0x61);
    },
    async inventory() { return { relativePaths: [], truncated: false }; }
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
    relativePaths: ["a.ts", "b.ts", "c.ts", "d.ts", "e.ts"]
  });
  const result = await adapter.invoke(input, {
    authorizationId: "authorization-3",
    receiptId: "receipt-3",
    idempotencyKey: "idempotency-3"
  });
  assert.equal(result.outcome, "failed_no_effect");
  if (result.outcome !== "failed_no_effect") throw new Error("Expected aggregate limit rejection.");
  assert.equal(result.errorCode, "REPOSITORY_AGGREGATE_LIMIT");
  assert.equal(reads, 4);
});

test("repository read input requires exactly one unique path selection", () => {
  const base = {
    organizationId: "org",
    ventureId: "venture",
    projectId: "project",
    rootId: "root",
    rootVersion: 1
  };
  assert.equal(repositoryReadInputSchema.safeParse({ ...base }).success, false);
  assert.equal(repositoryReadInputSchema.safeParse({ ...base, relativePath: "a.ts", relativePaths: ["b.ts"] }).success, false);
  assert.equal(repositoryReadInputSchema.safeParse({ ...base, relativePaths: ["a.ts", "a.ts"] }).success, false);
  assert.equal(repositoryReadInputSchema.safeParse({ ...base, relativePaths: Array.from({ length: 21 }, (_, i) => `src/${i}.ts`) }).success, false);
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
