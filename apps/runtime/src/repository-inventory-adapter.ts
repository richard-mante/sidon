import { createHash } from "node:crypto";
import { z } from "zod";
import type { RepositoryBrokerClient } from "./repository-broker-client.js";
import type { ToolAdapterRegistry } from "./tool-adapter-registry.js";

export const repositoryInventoryInputSchema = z.object({
  organizationId: z.string().trim().min(1).max(128),
  ventureId: z.string().trim().min(1).max(128),
  projectId: z.string().trim().min(1).max(128),
  rootId: z.string().trim().min(1).max(128),
  rootVersion: z.number().int().min(1),
  maxDepth: z.number().int().min(1).max(8).optional(),
  maxEntries: z.number().int().min(1).max(5000).optional()
}).strict();

export type RepositoryInventoryInput = z.infer<typeof repositoryInventoryInputSchema>;

/**
 * Lists only bounded, filtered relative paths. It never reads file contents;
 * each subsequent repository.read invocation must be separately approved.
 */
export function registerRepositoryInventoryAdapter(
  registry: ToolAdapterRegistry,
  broker: RepositoryBrokerClient
): void {
  registry.register<RepositoryInventoryInput>({
    ref: "repository.inventory",
    version: "1.0.0",
    idempotency: "required",
    inputSchema: repositoryInventoryInputSchema,
    async invoke(input, context) {
      let inventory;
      try {
        inventory = await broker.inventory({
          organizationId: input.organizationId,
          ventureId: input.ventureId,
          projectId: input.projectId,
          rootId: input.rootId,
          rootVersion: input.rootVersion,
          invocationId: context.receiptId,
          maxDepth: input.maxDepth ?? 8,
          maxEntries: input.maxEntries ?? 5000,
          timeoutMs: 10_000
        });
      } catch {
        return {
          outcome: "failed_no_effect",
          errorCode: "REPOSITORY_INVENTORY_FAILED",
          receipt: { rootId: input.rootId, rootVersion: input.rootVersion }
        };
      }
      const digest = createHash("sha256")
        .update(JSON.stringify(inventory.relativePaths))
        .digest("hex");
      return {
        outcome: "succeeded",
        receipt: {
          rootId: input.rootId,
          rootVersion: input.rootVersion,
          fileCount: inventory.relativePaths.length,
          truncated: inventory.truncated,
          pathsSha256: digest
        },
        // Relative paths are transient output, not durable receipt content.
        output: {
          relativePaths: inventory.relativePaths,
          fileCount: inventory.relativePaths.length,
          truncated: inventory.truncated
        }
      };
    }
  });
}
