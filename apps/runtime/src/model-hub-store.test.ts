import { strict as assert } from "node:assert";
import test from "node:test";
import Database from "better-sqlite3";
import { initializeAgentRegistry } from "./agent-registry.js";
import {
  assignAgentModelProfile,
  createModelProfile,
  initializeModelHubStore,
  listAgentModelAssignments,
  listModelProfiles,
  ModelHubStoreError,
  resolveAgentModelProfile
} from "./model-hub-store.js";

function createDatabase(): Database.Database {
  const db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  initializeAgentRegistry(db);
  initializeModelHubStore(db);
  const createdAt = "2026-12-15T00:00:00.000Z";
  const profile = {
    agentId: "research-agent",
    profileVersion: 1,
    name: "Research Agent",
    role: "Research",
    lifecycle: "active",
    scope: { organizationId: "org-1", ventureIds: ["venture-1"], projectIds: [] },
    skills: [],
    knowledgeCollectionRefs: [],
    procedureRefs: [],
    toolRefs: [],
    permissionGrantRefs: [],
    learningObjectives: [],
    createdBy: "founder:local",
    createdAt,
    updatedAt: createdAt
  };
  db.prepare("INSERT INTO agent_profiles(agent_id, profile_version, profile_json, created_at) VALUES (?, ?, ?, ?)")
    .run(profile.agentId, profile.profileVersion, JSON.stringify(profile), createdAt);
  db.prepare(`
    INSERT INTO agent_lifecycle_events(
      id, agent_id, profile_version, from_status, to_status, actor_id, reason, guards_json, occurred_at
    ) VALUES (?, ?, ?, NULL, 'active', ?, ?, '{}', ?)
  `).run("lifecycle-1", profile.agentId, profile.profileVersion, "founder:local", "Activated for model profile tests", createdAt);
  return db;
}

const profileInput = {
  id: "local-agent-default",
  name: "Local Agent Default",
  modelId: "ollama/qwen2.5-coder:7b",
  taskTypes: ["planning", "coding", "agentic_coding"],
  temperature: 0.2,
  maxOutputTokens: 2048,
  timeoutMs: 120000
};

const assignmentInput = {
  taskType: "planning",
  modelProfileId: "local-agent-default",
  modelProfileVersion: 1,
  scope: {
    organizationId: "org-1",
    ventureId: "venture-1",
    agentId: "research-agent"
  }
};

test("creates immutable, versioned local Ollama model profiles", () => {
  const db = createDatabase();
  try {
    const first = createModelProfile(db, profileInput, "founder:local", "2026-12-15T00:00:00.000Z");
    const second = createModelProfile(db, { ...profileInput, name: "Local Agent Default v2" }, "founder:local", "2026-12-15T00:01:00.000Z");
    assert.equal(first.version, 1);
    assert.equal(second.version, 2);
    assert.equal(listModelProfiles(db).length, 1);
    assert.equal(listModelProfiles(db)[0]?.version, 2);
    assert.throws(
      () => db.prepare("UPDATE model_profiles SET profile_json = '{}' WHERE profile_id = ?").run(first.id),
      /immutable/
    );
  } finally {
    db.close();
  }
});

test("assigns an exact version to an active agent in the exact venture scope", () => {
  const db = createDatabase();
  try {
    createModelProfile(db, profileInput, "founder:local", "2026-12-15T00:00:00.000Z");
    const assignment = assignAgentModelProfile(db, assignmentInput, "founder:local", "2026-12-15T00:02:00.000Z");
    assert.equal(assignment.modelProfileVersion, 1);
    assert.equal(assignment.scope.agentId, "research-agent");
    assert.equal(listAgentModelAssignments(db, { scope: assignmentInput.scope }).length, 1);
    assert.equal(
      resolveAgentModelProfile(db, { scope: assignmentInput.scope, taskType: "planning" })?.modelId,
      "ollama/qwen2.5-coder:7b"
    );
    assert.equal(resolveAgentModelProfile(db, { scope: assignmentInput.scope, taskType: "coding" }), null);
  } finally {
    db.close();
  }
});

test("appends replacement assignments without mutating earlier routing history", () => {
  const db = createDatabase();
  try {
    createModelProfile(db, profileInput, "founder:local", "2026-12-15T00:00:00.000Z");
    createModelProfile(db, { ...profileInput, name: "Local Agent Default v2", modelId: "ollama/llama3.2:3b" }, "founder:local", "2026-12-15T00:01:00.000Z");
    assignAgentModelProfile(db, assignmentInput, "founder:local", "2026-12-15T00:02:00.000Z");
    assignAgentModelProfile(db, { ...assignmentInput, modelProfileVersion: 2 }, "founder:local", "2026-12-15T00:03:00.000Z");
    assert.equal(listAgentModelAssignments(db, { scope: assignmentInput.scope }).length, 1);
    assert.equal(
      resolveAgentModelProfile(db, { scope: assignmentInput.scope, taskType: "planning" })?.modelId,
      "ollama/llama3.2:3b"
    );
    assert.throws(
      () => db.prepare("DELETE FROM agent_model_task_assignments").run(),
      /append-only/
    );
  } finally {
    db.close();
  }
});

test("rejects unsupported task types, missing profiles, and out-of-scope agents", () => {
  const db = createDatabase();
  try {
    createModelProfile(db, profileInput, "founder:local");
    assert.throws(
      () => assignAgentModelProfile(db, { ...assignmentInput, modelProfileVersion: 9 }, "founder:local"),
      (error: unknown) => error instanceof ModelHubStoreError && error.code === "MODEL_PROFILE_NOT_FOUND"
    );
    assert.throws(
      () => assignAgentModelProfile(db, { ...assignmentInput, taskType: "vision_analysis" }, "founder:local"),
      (error: unknown) => error instanceof ModelHubStoreError && error.code === "MODEL_TASK_UNSUPPORTED"
    );
    assert.throws(
      () => assignAgentModelProfile(db, {
        ...assignmentInput,
        scope: { ...assignmentInput.scope, ventureId: "other-venture" }
      }, "founder:local"),
      (error: unknown) => error instanceof ModelHubStoreError && error.code === "AGENT_SCOPE_UNAVAILABLE"
    );
    assert.throws(
      () => createModelProfile(db, { ...profileInput, modelId: "nvidia/nemotron" }, "founder:local"),
      /ollama/
    );
  } finally {
    db.close();
  }
});
