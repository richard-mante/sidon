import assert from "node:assert/strict";
import test from "node:test";
import type { AgentRunExecutionContext } from "./agent-run-executor.js";
import {
  createOllamaAgentRunExecutor,
  OllamaAgentRunExecutorError
} from "./ollama-agent-run-executor.js";

function createContext(overrides: Record<string, unknown> = {}) {
  const controller = new AbortController();
  const context = {
    run: {
      id: "run-1",
      taskType: "planning",
      modelProfileId: "local-planner",
      modelProfileVersion: 2
    },
    assignment: {
      id: "assignment-1",
      objective: "Plan a safe repository assessment.",
      inputRefs: ["knowledge:brief-1"],
      acceptanceCriteria: [{
        description: "Produce a staged assessment plan.",
        mandatory: true,
        verificationMethod: "independent_agent",
        evidenceType: "plan"
      }],
      limits: { maxDurationSeconds: 300 }
    },
    operation: {
      id: "operation-1",
      objective: "Assess the project repository.",
      category: "research",
      priority: "normal",
      acceptanceCriteria: []
    },
    modelProfile: {
      id: "local-planner",
      version: 2,
      name: "Local Planner",
      modelId: "ollama/qwen3:8b",
      taskTypes: ["planning"],
      timeoutMs: 90_000,
      maxOutputTokens: 1200,
      temperature: 0.15,
      topP: 0.9,
      createdAt: "2026-12-15T00:00:00.000Z",
      createdBy: "founder:local"
    },
    signal: controller.signal,
    invokeTool: async () => {
      throw new Error("Planning executor must not invoke tools.");
    },
    ...overrides
  };
  return { context: context as unknown as AgentRunExecutionContext, controller };
}

test("local planning executor uses the pinned Ollama profile and returns a proposed plan", async () => {
  const { context } = createContext();
  let requestedModel = "";
  let requestedMessages: Array<{ role: string; content: string }> = [];
  let requestedOptions: { timeoutMs?: number; numPredict?: number; temperature?: number; topP?: number; format?: string; signal?: AbortSignal } | undefined;
  const executor = createOllamaAgentRunExecutor(async (modelId, messages, _fetcher, options) => {
    requestedModel = modelId;
    requestedMessages = messages;
    requestedOptions = options;
    return {
      provider: "ollama",
      model: "qwen3:8b",
      content: JSON.stringify({
        summary: "Proposed plan: inventory the repository, map its architecture, then assess risks against the acceptance criteria.",
        evidenceRefs: []
      }),
      completedAt: "2026-12-15T00:00:00.000Z"
    };
  });

  const result = await executor(context);
  assert.equal(requestedModel, "ollama/qwen3:8b");
  assert.equal(requestedMessages[0]?.role, "system");
  assert.match(requestedMessages[0]?.content ?? "", /have not inspected files/);
  assert.match(requestedMessages[1]?.content ?? "", /Assess the project repository/);
  assert.equal(requestedOptions?.format, "json");
  assert.equal(requestedOptions?.timeoutMs, 90_000);
  assert.equal(requestedOptions?.numPredict, 1200);
  assert.equal(requestedOptions?.temperature, 0.15);
  assert.equal(requestedOptions?.topP, 0.9);
  assert.equal(result.evidenceRefs.length, 0);
  assert.match(result.summary, /^Proposed plan:/);
});

test("local planning executor fails closed when a run has no pinned local profile", async () => {
  const { context } = createContext({ modelProfile: null });
  let called = false;
  const executor = createOllamaAgentRunExecutor(async () => {
    called = true;
    throw new Error("should not run");
  });
  await assert.rejects(
    () => executor(context),
    (error: unknown) => error instanceof OllamaAgentRunExecutorError &&
      error.code === "AGENT_MODEL_PROFILE_UNAVAILABLE"
  );
  assert.equal(called, false);
});

test("local planning executor refuses unsupported task types without model calls", async () => {
  const { context } = createContext({
    run: { id: "run-1", taskType: "agentic_coding", modelProfileId: "local-planner", modelProfileVersion: 2 }
  });
  let called = false;
  const executor = createOllamaAgentRunExecutor(async () => {
    called = true;
    throw new Error("should not run");
  });
  await assert.rejects(
    () => executor(context),
    (error: unknown) => error instanceof OllamaAgentRunExecutorError &&
      error.code === "AGENT_TASK_UNSUPPORTED"
  );
  assert.equal(called, false);
});

test("local planning executor rejects model-invented evidence references", async () => {
  const { context } = createContext();
  const executor = createOllamaAgentRunExecutor(async () => ({
    provider: "ollama",
    model: "qwen3:8b",
    content: JSON.stringify({ summary: "A proposed plan.", evidenceRefs: ["repository:verified-file"] }),
    completedAt: "2026-12-15T00:00:00.000Z"
  }));
  await assert.rejects(
    () => executor(context),
    (error: unknown) => error instanceof OllamaAgentRunExecutorError &&
      error.code === "AGENT_MODEL_OUTPUT_INVALID"
  );
});

test("local planning executor does not start inference after run cancellation", async () => {
  const { context, controller } = createContext();
  controller.abort(new Error("cancelled"));
  let called = false;
  const executor = createOllamaAgentRunExecutor(async () => {
    called = true;
    throw new Error("should not run");
  });
  await assert.rejects(
    () => executor(context),
    (error: unknown) => error instanceof OllamaAgentRunExecutorError &&
      error.code === "AGENT_RUN_CANCELLED"
  );
  assert.equal(called, false);
});
