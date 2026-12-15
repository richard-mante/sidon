import { createHash } from "node:crypto";
import { z } from "zod";
import type { RepositoryBrokerClient } from "./repository-broker-client.js";
import type { ToolAdapterRegistry } from "./tool-adapter-registry.js";

const MAX_FILES_PER_INVOCATION = 20;
const MAX_TOTAL_BYTES = 1024 * 1024;
const MAX_TOTAL_DURATION_MS = 30_000;
const MAX_FILE_BYTES = 256 * 1024;

export const repositoryReadInputSchema = z.object({
  organizationId: z.string().trim().min(1).max(128),
  ventureId: z.string().trim().min(1).max(128),
  projectId: z.string().trim().min(1).max(128),
  rootId: z.string().trim().min(1).max(128),
  rootVersion: z.number().int().min(1),
  relativePath: z.string().min(1).max(4096).optional(),
  relativePaths: z.array(z.string().min(1).max(4096)).min(1).max(MAX_FILES_PER_INVOCATION).optional(),
  maxBytes: z.number().int().min(1).max(MAX_FILE_BYTES).optional()
}).strict().superRefine((value, context) => {
  const hasSingle = value.relativePath !== undefined;
  const hasMany = value.relativePaths !== undefined;
  if (hasSingle === hasMany) {
    context.addIssue({
      code: "custom",
      path: ["relativePath"],
      message: "Provide either one relativePath or a relativePaths list, but not both."
    });
  }
  if (value.relativePaths && new Set(value.relativePaths).size !== value.relativePaths.length) {
    context.addIssue({
      code: "custom",
      path: ["relativePaths"],
      message: "Repository inspection paths must be unique."
    });
  }
});

export type RepositoryReadInput = z.infer<typeof repositoryReadInputSchema>;

/**
 * Registers the only repository capability exposed to governed agents.
 * The native broker independently authenticates the runtime process and
 * revalidates the durable receipt, exact approved paths, live lease,
 * assignment, policy and project scope for every file read.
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
      const paths = input.relativePaths ?? (input.relativePath ? [input.relativePath] : []);
      const startedAt = Date.now();
      let totalBytes = 0;
      const files: Array<{ relativePath: string; text: string; bytesReturned: number }> = [];
      const evidence: Array<{ relativePath: string; bytesReturned: number; sha256: string }> = [];

      for (const relativePath of paths) {
        const remainingMs = MAX_TOTAL_DURATION_MS - (Date.now() - startedAt);
        if (remainingMs <= 0) {
          return {
            outcome: "failed_no_effect",
            errorCode: "REPOSITORY_INSPECTION_TIMEOUT",
            receipt: { completedFiles: files.length, totalBytes, failedPath: relativePath }
          };
        }
        const perFileLimit = Math.min(input.maxBytes ?? MAX_FILE_BYTES, MAX_TOTAL_BYTES - totalBytes);
        if (perFileLimit < 1) {
          return {
            outcome: "failed_no_effect",
            errorCode: "REPOSITORY_AGGREGATE_LIMIT",
            receipt: { completedFiles: files.length, totalBytes, failedPath: relativePath }
          };
        }
        let content: Buffer;
        try {
          content = await broker.readFile({
            organizationId: input.organizationId,
            ventureId: input.ventureId,
            projectId: input.projectId,
            rootId: input.rootId,
            rootVersion: input.rootVersion,
            invocationId: context.receiptId,
            relativePath,
            maxBytes: perFileLimit,
            timeoutMs: Math.min(10_000, remainingMs)
          });
        } catch {
          return {
            outcome: "failed_no_effect",
            errorCode: "REPOSITORY_READ_FAILED",
            receipt: { completedFiles: files.length, totalBytes, failedPath: relativePath }
          };
        }

        totalBytes += content.byteLength;
        if (totalBytes > MAX_TOTAL_BYTES) {
          return {
            outcome: "failed_no_effect",
            errorCode: "REPOSITORY_AGGREGATE_LIMIT",
            receipt: { completedFiles: files.length, totalBytes, failedPath: relativePath }
          };
        }
        const text = content.toString("utf8");
        files.push({ relativePath, text, bytesReturned: content.byteLength });
        evidence.push({
          relativePath,
          bytesReturned: content.byteLength,
          sha256: createHash("sha256").update(content).digest("hex")
        });
      }

      return {
        outcome: "succeeded",
        receipt: {
          files: evidence,
          fileCount: evidence.length,
          totalBytes
        },
        // Source text is transient output and is never persisted in the receipt.
        output: { files, fileCount: files.length, totalBytes }
      };
    }
  });
}
