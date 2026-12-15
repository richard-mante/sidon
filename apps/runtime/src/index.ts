import { closeSync, readSync } from "node:fs";
import { startRuntimeServer } from "./server.js";

process.umask(0o077);

function readCapability(fd: number): string {
  const chunks: Buffer[] = [];
  const buffer = Buffer.alloc(256);
  try {
    while (true) {
      const count = readSync(fd, buffer, 0, buffer.length, null);
      if (count === 0) break;
      chunks.push(Buffer.from(buffer.subarray(0, count)));
    }
  } finally {
    closeSync(fd);
  }
  return Buffer.concat(chunks).toString("utf8");
}

const socketIndex = process.argv.indexOf("--socket");
const databaseIndex = process.argv.indexOf("--database");
const brokerSocketIndex = process.argv.indexOf("--repository-broker-socket");
const capabilityFd = Number(process.env.SIDON_CAPABILITY_FD);
const brokerCapabilityFd = Number(process.env.SIDON_REPOSITORY_BROKER_CAPABILITY_FD);

if (socketIndex < 0 || databaseIndex < 0 || brokerSocketIndex < 0 ||
    !Number.isInteger(capabilityFd) || capabilityFd < 3 ||
    !Number.isInteger(brokerCapabilityFd) || brokerCapabilityFd < 3 ||
    capabilityFd === brokerCapabilityFd) {
  throw new Error("Runtime must be started by the SIDON native host with separate capability channels.");
}

const socketPath = process.argv[socketIndex + 1];
const databasePath = process.argv[databaseIndex + 1];
const repositoryBrokerSocketPath = process.argv[brokerSocketIndex + 1];

if (!socketPath || !databasePath || !repositoryBrokerSocketPath) {
  throw new Error("Runtime startup arguments are incomplete.");
}

const capability = readCapability(capabilityFd);
const repositoryBrokerCapability = readCapability(brokerCapabilityFd);

if (!/^[a-f0-9]{64}$/i.test(capability) ||
    !/^[a-f0-9]{64}$/i.test(repositoryBrokerCapability)) {
  throw new Error("Runtime launch or repository broker capability is invalid.");
}

const server = await startRuntimeServer({
  socketPath,
  databasePath,
  capability,
  repositoryBrokerSocketPath,
  repositoryBrokerCapability
});
const shutdown = () => server.close();
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
