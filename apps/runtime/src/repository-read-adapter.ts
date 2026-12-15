import { createHash } from "node:crypto";
import { z } from "zod";
import type { RepositoryBrokerClient } from "./repository-broker-client.js";
import type { ToolAdapterRegistry } from "./tool-adapter-registry.js";

export const repositoryReadInputSchema = z.object({
  organizationId: z.string().trim().min(1).max(128),
  ventureId: z.string().trim().min(1).max(128),
  projectId: z.string().trim().min(1).max(128),
  rootId: z.string().trim().min(1).max(128),
  rootVersion: z.number().int().min(1),
  relativePath: z.string().min(1).max(4096),
  maxBytes: z.number().int().min(1).max(256 * 1024).optional()
}).strict();

export type RepositoryReadInput = z.infer<typeof repositoryReadInputSchema>;

/**
 * Registers the only repository capability exposed to governed agents.
 * The native broker independently authenticates the runtime process and
 * revalidates the durable receipt, live lease, assignment, policy and project
 * scope for every file read.
 */
export function registerRepositoryReadAdapter(
  registry: ToolAdapterRegistry,
  broker: RepositoryBrokerClient
): void {
  registry.register<RepositoryReadInput>({
    ref: "repository.read",
    version: "1.0.0",
    idempotency: "required",
    inputSchema: repositoryReadInputSchema,
    async invoke(input, context) {
      const content = await broker.readFile({
        ...input,
        invocationId: context.receiptId
      });
      const text = content.toString("utf8");
      return {
        outcome: "succeeded",
        receipt: {
          relativePath: input.relativePath,
          bytesReturned: content.byteLength,
          sha256: createHash("sha256").update(content).digest("hex")
        },
        // Content is transient tool output. It is deliberately not written to
        // the durable invocation receipt, which stores metadata only.
        output: {
          relativePath: input.relativePath,
          text,
          bytesReturned: content.byteLength
        }
      };
    }
  });
}
