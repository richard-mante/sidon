import assert from "node:assert/strict";
import test from "node:test";
import { createHash, randomUUID } from "node:crypto";
import type { AgentRunExecutionContext } from "./agent-run-executor.js";
import {
  createOllamaRepositoryAgentRunExecutor,
  OllamaAgentRunExecutorError
} from "./ollama-repository-agent-executor.js";
import type { OllamaAgentGenerator } from "./ollama-agent-run-executor.js";

const rootId = "00000000-0000-4000-8000-000000000001";
const rootVersion = 2;
const receiptOne = "00000000-0000-4000-8000-000000000011";
const receiptTwo = "00000000-0000-4000-8000-000000000012";

function createContext(overrides: Record<string, unknown> = {}) {
  const controller = new AbortController();
  const calls: Array<{ request: Record<string, unknown>; payload: Record<string, unknown> }> = [];
  const context = {
    run: {
      id: randomUUID(),
      taskType: "planning",
      modelProfileId: "local-research",
      modelProfileVersion: 1
    },
    assignment: {
      id: randomUUID(),
      scope: {
        organizationId: "org-test",
        ventureId: "venture-test",
        projectId: "project-test"
      },
      agentId: "agent:research",
      objective: "Assess the project repository and identify its main components.",
      inputRefs: [`repository-root:${rootId}@${rootVersion}`],
      allowedToolRefs: ["repository.inventory", "repository.read"],
      permissionGrantRefs: ["grant:repository-project"],
      acceptanceCriteria: [{
        description: "Provide a source-backed repository overview.",
        mandatory: true,
        verificationMethod: "independent_agent",
        evidenceType: "repository-analysis"
      }],
      limits: { maxDurationSeconds: 300 }
    },
    agent: {
      agentId: "agent:research",
      toolRefs: ["repository.inventory", "repository.read"],
      permissionGrantRefs: ["grant:repository-project"]
    },
    operation: {
      id: randomUUID(),
      objective: "Produce a source-backed repository overview.",
      category: "research",
      priority: "normal",
      acceptanceCriteria: []
    },
    modelProfile: {
      id: "local-research",
      version: 1,
      name: "Local Research",
      modelId: "ollama/qwen3:8b",
      taskTypes: ["planning"],
      timeoutMs: 90_000,
      maxOutputTokens: 1600,
      createdAt: "2026-12-15T00:00:00.000Z",
      createdBy: "founder:local"
    },
    lease: { acquiredAt: "2026-12-15T00:00:00.000Z" },
    signal: controller.signal,
    checkpoint: () => ({
      id: randomUUID(),
      runId: "run-test",
      sequence: 1,
      payloadDigest: "a".repeat(64),
      createdAt: "2026-12-15T00:00:00.000Z"
    }),
    invokeTool: async (input: { request: Record<string, unknown>; payload: Record<string, unknown> }) => {
      calls.push(input);
      return {
        state: "succeeded",
        receipt: { id: calls.length === 1 ? receiptOne : receiptTwo },
        output: calls.length === 1
          ? { relativePaths: ["src/index.ts", "package.json"], fileCount: 2, truncated: false }
          : { files: [{ relativePath: "src/index.ts", text: "export const ready = true;", bytesReturned: 26 }], fileCount: 1, totalBytes: 26 }
      };
    },
    ...overrides
  };
  return { context: context as unknown as AgentRunExecutionContext, calls, controller };
}

function generator(turns: unknown[]): OllamaAgentGenerator {
  let index = 0;
  return async () => {
    const turn = turns[index++];
    if (turn === undefined) throw new Error("Unexpected extra model turn.");
    return {
      provider: "ollama",
      model: "qwen3:8b",
      content: JSON.stringify(turn),
      completedAt: "2026-12-15T00:00:00.000Z"
    };
  };
}

test("repository executor uses only assigned roots and governed read-only tools", async () => {
  const { context, calls } = createContext();
  const executor = createOllamaRepositoryAgentRunExecutor(generator([
    {
      kind: "tool_call",
      tool: "repository.inventory",
      arguments: { rootId, rootVersion, maxDepth: 8, maxEntries: 5000 }
    },
    {
      kind: "tool_call",
      tool: "repository.read",
      arguments: { rootId, rootVersion, relativePath: "src/index.ts", maxBytes: 256 * 1024 }
    },
    {
      kind: "final",
      summary: "The repository has a TypeScript entry point and a package manifest. The source entry point exports the readiness flag.",
      evidenceRefs: [`sidon:tool-receipt:${receiptOne}`, `sidon:tool-receipt:${receiptTwo}`]
    }
  ]));

  const result = await executor(context);
  assert.equal(calls.length, 2);
  assert.equal(calls[0]?.request.actorType, "agent");
  assert.equal(calls[0]?.request.actorId, "agent:research");
  assert.equal(calls[0]?.request.operationId, context.operation.id);
  assert.equal(calls[0]?.request.actionClass, "B");
  assert.equal(calls[0]?.request.risk, "low");
  assert.equal(calls[0]?.request.environment, "local");
  assert.equal(calls[0]?.request.toolRef, "repository.inventory");
  assert.deepEqual(calls[0]?.payload, {
    organizationId: "org-test",
    ventureId: "venture-test",
    projectId: "project-test",
    rootId,
    rootVersion,
    maxDepth: 4,
    maxEntries: 200
  });
  assert.deepEqual(calls[1]?.payload, {
    organizationId: "org-test",
    ventureId: "venture-test",
    projectId: "project-test",
    rootId,
    rootVersion,
    relativePath: "src/index.ts",
    maxBytes: 8192
  });
  assert.deepEqual(result.evidenceRefs, [
    `sidon:tool-receipt:${receiptOne}`,
    `sidon:tool-receipt:${receiptTwo}`
  ]);
});

test("repository executor rejects conflicting versions of an assigned root", async () => {
  const { context, calls } = createContext({
    assignment: {
      scope: { organizationId: "org-test", ventureId: "venture-test", projectId: "project-test" },
      agentId: "agent:research",
      objective: "Inspect the repository.",
      inputRefs: [
        `repository-root:${rootId}@1`,
        `repository-root:${rootId}@2`
      ],
      allowedToolRefs: ["repository.inventory", "repository.read"],
      acceptanceCriteria: [],
      limits: { maxDurationSeconds: 300 }
    }
  });
  const executor = createOllamaRepositoryAgentRunExecutor(generator([{
    kind: "final",
    summary: "No inspection was performed.",
    evidenceRefs: []
  }]));
  await assert.rejects(
    () => executor(context),
    (error: unknown) => error instanceof OllamaAgentRunExecutorError &&
      error.code === "AGENT_REPOSITORY_ROOT_REFERENCE_CONFLICT"
  );
  assert.equal(calls.length, 0);
});

test("repository executor rejects assignments with more than ten repository roots", async () => {
  const references = Array.from({ length: 11 }, (_, index) =>
    `repository-root:00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}@1`
  );
  const { context, calls } = createContext({
    assignment: {
      scope: { organizationId: "org-test", ventureId: "venture-test", projectId: "project-test" },
      agentId: "agent:research",
      objective: "Inspect the repository.",
      inputRefs: references,
      allowedToolRefs: ["repository.inventory", "repository.read"],
      acceptanceCriteria: [],
      limits: { maxDurationSeconds: 300 }
    }
  });
  const executor = createOllamaRepositoryAgentRunExecutor(generator([{
    kind: "final",
    summary: "No inspection was performed.",
    evidenceRefs: []
  }]));
  await assert.rejects(
    () => executor(context),
    (error: unknown) => error instanceof OllamaAgentRunExecutorError &&
      error.code === "AGENT_REPOSITORY_ROOT_LIMIT"
  );
  assert.equal(calls.length, 0);
});

test("repository executor falls back to planning when assignment has no shared permission grant", async () => {
  const { context, calls } = createContext({
    assignment: {
      scope: { organizationId: "org-test", ventureId: "venture-test", projectId: "project-test" },
      agentId: "agent:research",
      objective: "Plan a repository review.",
      inputRefs: [`repository-root:${rootId}@${rootVersion}`],
      allowedToolRefs: ["repository.inventory", "repository.read"],
      permissionGrantRefs: [],
      acceptanceCriteria: [],
      limits: { maxDurationSeconds: 300 }
    }
  });
  const executor = createOllamaRepositoryAgentRunExecutor(generator([{
    summary: "Proposed plan: request a valid project-scoped permission grant before inspecting files.",
    evidenceRefs: []
  }]));
  const result = await executor(context);
  assert.equal(calls.length, 0);
  assert.equal(result.evidenceRefs.length, 0);
  assert.match(result.summary, /permission grant/);
});

test("repository executor rejects roots not attached to the approved assignment", async () => {
  const { context, calls } = createContext();
  const executor = createOllamaRepositoryAgentRunExecutor(generator([{
    kind: "tool_call",
    tool: "repository.inventory",
    arguments: {
      rootId: "00000000-0000-4000-8000-000000000099",
      rootVersion: 1
    }
  }]));
  await assert.rejects(
    () => executor(context),
    (error: unknown) => error instanceof OllamaAgentRunExecutorError &&
      error.code === "AGENT_REPOSITORY_ROOT_NOT_ASSIGNED"
  );
  assert.equal(calls.length, 0);
});

test("repository executor rejects model-supplied scope overrides", async () => {
  const { context, calls } = createContext();
  const executor = createOllamaRepositoryAgentRunExecutor(generator([{
    kind: "tool_call",
    tool: "repository.read",
    arguments: {
      rootId,
      rootVersion,
      relativePath: "src/index.ts",
      organizationId: "other-org"
    }
  }]));
  await assert.rejects(
    () => executor(context),
    (error: unknown) => error instanceof OllamaAgentRunExecutorError &&
      error.code === "AGENT_TOOL_ARGUMENTS_INVALID"
  );
  assert.equal(calls.length, 0);
});

test("repository executor refuses tool calls outside both assignment and agent profile grants", async () => {
  const { context, calls } = createContext({
    assignment: {
      scope: { organizationId: "org-test", ventureId: "venture-test", projectId: "project-test" },
      agentId: "agent:research",
      objective: "Inspect the repository.",
      inputRefs: [`repository-root:${rootId}@${rootVersion}`],
      allowedToolRefs: ["repository.inventory"],
      acceptanceCriteria: [],
      limits: { maxDurationSeconds: 300 }
    }
  });
  const executor = createOllamaRepositoryAgentRunExecutor(generator([{
    kind: "tool_call",
    tool: "repository.read",
    arguments: { rootId, rootVersion, relativePath: "src/index.ts" }
  }]));
  await assert.rejects(
    () => executor(context),
    (error: unknown) => error instanceof OllamaAgentRunExecutorError &&
      error.code === "AGENT_TOOL_NOT_ASSIGNED"
  );
  assert.equal(calls.length, 0);
});

test("repository executor rejects evidence references not backed by successful receipts", async () => {
  const { context } = createContext();
  const executor = createOllamaRepositoryAgentRunExecutor(generator([{
    kind: "final",
    summary: "A repository summary.",
    evidenceRefs: ["sidon:tool-receipt:00000000-0000-4000-8000-000000000099"]
  }]));
  await assert.rejects(
    () => executor(context),
    (error: unknown) => error instanceof OllamaAgentRunExecutorError &&
      error.code === "AGENT_MODEL_EVIDENCE_INVALID"
  );
});

test("repository executor falls back to planning when no project root is assigned", async () => {
  const { context, calls } = createContext({
    assignment: {
      scope: { organizationId: "org-test", ventureId: "venture-test" },
      agentId: "agent:research",
      objective: "Plan the work.",
      inputRefs: [`repository-root:${rootId}@${rootVersion}`],
      allowedToolRefs: ["repository.inventory", "repository.read"],
      acceptanceCriteria: [],
      limits: { maxDurationSeconds: 300 }
    }
  });
  const executor = createOllamaRepositoryAgentRunExecutor(generator([{
    summary: "Proposed plan: request a project-scoped repository registration before inspection.",
    evidenceRefs: []
  }]));
  const result = await executor(context);
  assert.equal(calls.length, 0);
  assert.equal(result.evidenceRefs.length, 0);
  assert.match(result.summary, /project-scoped/);
});


test("repository executor safely skips a completed tool call when resuming with fresh context", async () => {
  const callKey = JSON.stringify({
    tool: "repository.inventory",
    arguments: { rootId, rootVersion }
  });
  const completedDigest = createHash("sha256").update(callKey, "utf8").digest("hex");
  const checkpoints: Array<Record<string, unknown>> = [];
  const { context, calls } = createContext({
    resumeCheckpoint: {
      id: randomUUID(),
      runId: "source-run",
      sequence: 1,
      payload: {
        version: 1,
        phase: "repository-research",
        completedTurns: 1,
        evidenceRefs: ["sidon:tool-receipt:prior-receipt"],
        seenCallDigests: [completedDigest]
      },
      payloadDigest: "b".repeat(64),
      createdAt: "2026-12-15T00:00:00.000Z"
    },
    checkpoint: (payload: Record<string, unknown>) => {
      checkpoints.push(payload);
      return {
        id: randomUUID(),
        runId: "successor-run",
        sequence: checkpoints.length,
        payloadDigest: "c".repeat(64),
        createdAt: "2026-12-15T00:00:01.000Z"
      };
    }
  });
  const executor = createOllamaRepositoryAgentRunExecutor(generator([
    {
      kind: "tool_call",
      tool: "repository.inventory",
      arguments: { rootId, rootVersion }
    },
    {
      kind: "tool_call",
      tool: "repository.read",
      arguments: { rootId, rootVersion, relativePath: "src/index.ts" }
    },
    {
      kind: "final",
      summary: "Fresh evidence confirms the repository entry point.",
      evidenceRefs: [`sidon:tool-receipt:${receiptOne}`]
    }
  ]));

  const result = await executor(context);
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.request.toolRef, "repository.read");
  assert.equal(checkpoints.length, 1);
  assert.equal(checkpoints[0]?.completedTurns, 3);
  assert.deepEqual(result.evidenceRefs, [`sidon:tool-receipt:${receiptOne}`]);
});
