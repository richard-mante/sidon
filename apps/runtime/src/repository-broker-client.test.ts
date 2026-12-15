import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, type Socket } from "node:net";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createRepositoryBrokerClient } from "./repository-broker-client.js";

const capability = "a".repeat(64);

async function withBroker(
  respond: (request: Record<string, unknown>) => Record<string, unknown>,
  run: (socketPath: string) => Promise<void>
): Promise<void> {
  const directory = mkdtempSync(join(tmpdir(), "sidon-repository-broker-"));
  const socketPath = join(directory, "broker.sock");
  const server = createServer((socket: Socket) => {
    let data = Buffer.alloc(0);
    socket.on("data", (chunk) => {
      data = Buffer.concat([data, chunk]);
      if (data.length < 4) return;
      const length = data.readUInt32BE(0);
      if (data.length < length + 4) return;
      const request = JSON.parse(data.subarray(4, length + 4).toString("utf8")) as Record<string, unknown>;
      const response = Buffer.from(JSON.stringify(respond(request)));
      const header = Buffer.alloc(4);
      header.writeUInt32BE(response.length, 0);
      socket.end(Buffer.concat([header, response]));
    });
  });
  server.listen(socketPath);
  await once(server, "listening");
  try {
    await run(socketPath);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    rmSync(directory, { recursive: true, force: true });
  }
}

const scope = {
  organizationId: "org",
  ventureId: "venture",
  projectId: "project",
  rootId: "root",
  rootVersion: 1,
  invocationId: "invocation",
  relativePath: "src/index.ts",
  maxBytes: 1024
};

test("repository broker client sends a scoped read and decodes bounded content", async () => {
  await withBroker((request) => ({
    version: 1,
    requestId: request.requestId,
    ok: true,
    contentBase64: Buffer.from("export const ready = true;").toString("base64")
  }), async (socketPath) => {
    const client = createRepositoryBrokerClient({ socketPath, capability });
    const content = await client.readFile(scope);
    assert.equal(content.toString("utf8"), "export const ready = true;");
  });
});

test("repository broker client rejects traversal before connecting", async () => {
  const client = createRepositoryBrokerClient({ socketPath: "/not-used.sock", capability });
  await assert.rejects(
    client.readFile({ ...scope, relativePath: "../outside" }),
    /request is invalid/
  );
});

test("repository broker client rejects mismatched response identity", async () => {
  await withBroker(() => ({
    version: 1,
    requestId: "another-request",
    ok: true,
    contentBase64: Buffer.from("no").toString("base64")
  }), async (socketPath) => {
    const client = createRepositoryBrokerClient({ socketPath, capability });
    await assert.rejects(client.readFile(scope), /identity is invalid/);
  });
});

test("repository broker client rejects non-canonical or oversized base64 responses", async () => {
  await withBroker((request) => ({
    version: 1,
    requestId: request.requestId,
    ok: true,
    contentBase64: "YQ==AAAA"
  }), async (socketPath) => {
    const client = createRepositoryBrokerClient({ socketPath, capability });
    await assert.rejects(client.readFile(scope), /protocol contract/);
  });
});
