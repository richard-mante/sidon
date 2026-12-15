import { randomUUID } from "node:crypto";
import { connect } from "node:net";

const PROTOCOL_VERSION = 1;
const MAX_REQUEST_FRAME_BYTES = 16 * 1024;
const MAX_RESPONSE_FRAME_BYTES = 1_500 * 1024;
const MAX_FILE_BYTES = 1024 * 1024;

export type RepositoryReadScope = {
  organizationId: string;
  ventureId: string;
  projectId: string;
  rootId: string;
  rootVersion: number;
  invocationId: string;
};

export type RepositoryInventoryResult = { relativePaths: string[]; truncated: boolean };

export type RepositoryBrokerClient = {
  readFile(input: RepositoryReadScope & { relativePath: string; maxBytes?: number; timeoutMs?: number }): Promise<Buffer>;
  inventory(input: RepositoryReadScope & { maxDepth?: number; maxEntries?: number; timeoutMs?: number }): Promise<RepositoryInventoryResult>;
};

function validIdentifier(value: string): boolean {
  return typeof value === "string" && value.trim().length > 0 && value.length <= 128;
}

function validRelativePath(value: string): boolean {
  if (!value || Buffer.byteLength(value, "utf8") > 4096 || value.includes("\0") ||
      value.startsWith("/") || value.startsWith("\\") || value.includes(":")) return false;
  return !value.split(/[\\/]/).some((part) => !part || part === "." || part === "..");
}

function frame(payload: Buffer, maximum: number): Buffer {
  if (payload.length === 0 || payload.length > maximum) {
    throw new Error("Repository broker frame exceeds the protocol limit.");
  }
  const header = Buffer.allocUnsafe(4);
  header.writeUInt32BE(payload.length, 0);
  return Buffer.concat([header, payload]);
}

function requestOnce(
  socketPath: string,
  request: Record<string, unknown>,
  timeoutMs: number
): Promise<Record<string, unknown>> {
  const payload = Buffer.from(JSON.stringify(request), "utf8");
  const outgoing = frame(payload, MAX_REQUEST_FRAME_BYTES);
  return new Promise((resolve, reject) => {
    const socket = connect(socketPath);
    let received = Buffer.alloc(0);
    let expectedLength: number | undefined;
    let settled = false;
    const finish = (error?: Error, value?: Record<string, unknown>) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      if (error) reject(error);
      else resolve(value!);
    };
    socket.setTimeout(timeoutMs, () => finish(new Error("Repository broker request timed out.")));
    socket.once("error", (error) => finish(new Error(`Repository broker connection failed: ${error.message}`)));
    socket.on("data", (chunk: Buffer) => {
      received = Buffer.concat([received, chunk]);
      if (received.length > MAX_RESPONSE_FRAME_BYTES + 4) {
        finish(new Error("Repository broker response exceeds the protocol limit."));
        return;
      }
      if (expectedLength === undefined && received.length >= 4) {
        expectedLength = received.readUInt32BE(0);
        if (expectedLength === 0 || expectedLength > MAX_RESPONSE_FRAME_BYTES) {
          finish(new Error("Repository broker response frame is invalid."));
          return;
        }
      }
      if (expectedLength !== undefined && received.length >= expectedLength + 4) {
        if (received.length !== expectedLength + 4) {
          finish(new Error("Repository broker returned trailing frame data."));
          return;
        }
        try {
          const parsed: unknown = JSON.parse(received.subarray(4).toString("utf8"));
          if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
            throw new Error("Response must be an object.");
          }
          finish(undefined, parsed as Record<string, unknown>);
        } catch {
          finish(new Error("Repository broker returned an invalid response."));
        }
      }
    });
    socket.once("connect", () => socket.write(outgoing));
    socket.once("end", () => {
      if (!settled) finish(new Error("Repository broker closed before completing its response."));
    });
  });
}

export function createRepositoryBrokerClient(input: {
  socketPath: string;
  capability: string;
  timeoutMs?: number;
}): RepositoryBrokerClient {
  if (!input.socketPath || !/^[a-f0-9]{64}$/i.test(input.capability)) {
    throw new Error("Repository broker startup configuration is invalid.");
  }
  const timeoutMs = input.timeoutMs ?? 10_000;
  return {
    async readFile(request) {
      for (const value of [
        request.organizationId, request.ventureId, request.projectId,
        request.rootId, request.invocationId
      ]) {
        if (!validIdentifier(value)) throw new Error("Repository inspection scope is invalid.");
      }
      if (!Number.isSafeInteger(request.rootVersion) || request.rootVersion < 1 ||
          !validRelativePath(request.relativePath)) {
        throw new Error("Repository inspection request is invalid.");
      }
      const maxBytes = request.maxBytes ?? 256 * 1024;
      if (!Number.isInteger(maxBytes) || maxBytes < 1 || maxBytes > MAX_FILE_BYTES) {
        throw new Error("Repository inspection file limit is invalid.");
      }
      const requestId = randomUUID();
      const requestTimeout = request.timeoutMs ?? timeoutMs;
      if (!Number.isInteger(requestTimeout) || requestTimeout < 1 || requestTimeout > timeoutMs) {
        throw new Error("Repository inspection timeout is invalid.");
      }
      const response = await requestOnce(input.socketPath, {
        version: PROTOCOL_VERSION,
        requestId,
        capability: input.capability,
        operation: "repository.read",
        organizationId: request.organizationId,
        ventureId: request.ventureId,
        projectId: request.projectId,
        rootId: request.rootId,
        rootVersion: request.rootVersion,
        invocationId: request.invocationId,
        relativePath: request.relativePath,
        maxBytes
      }, requestTimeout);
      if (response.version !== PROTOCOL_VERSION || response.requestId !== requestId) {
        throw new Error("Repository broker response identity is invalid.");
      }
      if (response.ok === false && typeof response.error === "string" &&
          response.error.length > 0 && response.error.length <= 512 &&
          response.contentBase64 === undefined) {
        throw new Error(response.error);
      }
      if (response.ok !== true || typeof response.contentBase64 !== "string" ||
          response.error !== undefined ||
          response.contentBase64.length > Math.ceil(MAX_FILE_BYTES / 3) * 4 ||
          response.contentBase64.length % 4 !== 0 ||
          !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(response.contentBase64)) {
        throw new Error("Repository broker response does not match the protocol contract.");
      }
      const bytes = Buffer.from(response.contentBase64, "base64");
      if (bytes.length > maxBytes || bytes.toString("base64") !== response.contentBase64) {
        throw new Error("Repository broker returned invalid or oversized file content.");
      }
      return bytes;
    },
    async inventory(request) {
      for (const value of [
        request.organizationId, request.ventureId, request.projectId,
        request.rootId, request.invocationId
      ]) {
        if (!validIdentifier(value)) throw new Error("Repository inventory scope is invalid.");
      }
      if (!Number.isSafeInteger(request.rootVersion) || request.rootVersion < 1) {
        throw new Error("Repository inventory root version is invalid.");
      }
      const maxDepth = request.maxDepth ?? 8;
      const maxEntries = request.maxEntries ?? 5000;
      if (!Number.isInteger(maxDepth) || maxDepth < 1 || maxDepth > 8 ||
          !Number.isInteger(maxEntries) || maxEntries < 1 || maxEntries > 5000) {
        throw new Error("Repository inventory limits are invalid.");
      }
      const requestId = randomUUID();
      const requestTimeout = request.timeoutMs ?? timeoutMs;
      if (!Number.isInteger(requestTimeout) || requestTimeout < 1 || requestTimeout > timeoutMs) {
        throw new Error("Repository inventory timeout is invalid.");
      }
      const response = await requestOnce(input.socketPath, {
        version: PROTOCOL_VERSION,
        requestId,
        capability: input.capability,
        operation: "repository.inventory",
        organizationId: request.organizationId,
        ventureId: request.ventureId,
        projectId: request.projectId,
        rootId: request.rootId,
        rootVersion: request.rootVersion,
        invocationId: request.invocationId,
        maxDepth,
        maxEntries
      }, requestTimeout);
      if (response.version !== PROTOCOL_VERSION || response.requestId !== requestId) {
        throw new Error("Repository broker response identity is invalid.");
      }
      if (response.ok === false && typeof response.error === "string" &&
          response.error.length > 0 && response.error.length <= 512 &&
          response.contentBase64 === undefined) {
        throw new Error(response.error);
      }
      if (response.ok !== true || typeof response.contentBase64 !== "string" ||
          response.error !== undefined || response.contentBase64.length > 1_400_000 ||
          response.contentBase64.length % 4 !== 0 ||
          !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(response.contentBase64)) {
        throw new Error("Repository inventory response does not match the protocol contract.");
      }
      const bytes = Buffer.from(response.contentBase64, "base64");
      if (bytes.toString("base64") !== response.contentBase64 || bytes.length > 1024 * 1024) {
        throw new Error("Repository broker returned an invalid or oversized inventory.");
      }
      let parsed: unknown;
      try { parsed = JSON.parse(bytes.toString("utf8")); }
      catch { throw new Error("Repository broker returned malformed inventory data."); }
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
        throw new Error("Repository broker returned malformed inventory data.");
      }
      const inventory = parsed as Record<string, unknown>;
      if (!Array.isArray(inventory.relativePaths) ||
          !inventory.relativePaths.every(path => typeof path === "string" && validRelativePath(path)) ||
          new Set(inventory.relativePaths).size !== inventory.relativePaths.length ||
          typeof inventory.truncated !== "boolean" ||
          inventory.relativePaths.length > maxEntries) {
        throw new Error("Repository broker inventory violates the response contract.");
      }
      return { relativePaths: inventory.relativePaths as string[], truncated: inventory.truncated };
    }
  };
}
