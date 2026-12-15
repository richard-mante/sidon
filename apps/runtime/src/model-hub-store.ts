import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import {
  modelProfileCreateCommandSchema,
  modelProfileListCommandSchema,
  modelProfileSchema,
  modelTaskAssignmentCreateCommandSchema,
  modelTaskAssignmentListCommandSchema,
  modelTaskAssignmentResolveCommandSchema,
  modelTaskAssignmentSchema,
  type ModelProfile,
  type ModelTaskAssignment
} from "@sidon/contracts";
import { getAgentProfile } from "./agent-registry.js";

type Row = Record<string, unknown>;

export class ModelHubStoreError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "ModelHubStoreError";
  }
}

export function initializeModelHubStore(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS model_profiles (
      profile_id TEXT NOT NULL,
      profile_version INTEGER NOT NULL CHECK(profile_version > 0),
      profile_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      created_by TEXT NOT NULL,
      PRIMARY KEY(profile_id, profile_version)
    );

    CREATE TABLE IF NOT EXISTS agent_model_task_assignments (
      id TEXT PRIMARY KEY,
      task_type TEXT NOT NULL,
      model_profile_id TEXT NOT NULL,
      model_profile_version INTEGER NOT NULL,
      organization_id TEXT NOT NULL,
      venture_id TEXT NOT NULL,
      agent_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      created_by TEXT NOT NULL,
      FOREIGN KEY(model_profile_id, model_profile_version)
        REFERENCES model_profiles(profile_id, profile_version)
    );

    CREATE INDEX IF NOT EXISTS agent_model_task_assignments_scope_idx
      ON agent_model_task_assignments(
        organization_id, venture_id, agent_id, task_type, created_at DESC
      );

    CREATE TRIGGER IF NOT EXISTS model_profiles_no_update
      BEFORE UPDATE ON model_profiles BEGIN
        SELECT RAISE(ABORT, 'model profile versions are immutable');
      END;
    CREATE TRIGGER IF NOT EXISTS model_profiles_no_delete
      BEFORE DELETE ON model_profiles BEGIN
        SELECT RAISE(ABORT, 'model profile versions are immutable');
      END;
    CREATE TRIGGER IF NOT EXISTS agent_model_task_assignments_no_update
      BEFORE UPDATE ON agent_model_task_assignments BEGIN
        SELECT RAISE(ABORT, 'agent model assignments are append-only');
      END;
    CREATE TRIGGER IF NOT EXISTS agent_model_task_assignments_no_delete
      BEFORE DELETE ON agent_model_task_assignments BEGIN
        SELECT RAISE(ABORT, 'agent model assignments are append-only');
      END;
  `);
}

export function createModelProfile(
  db: Database.Database,
  inputValue: unknown,
  actorId: string,
  createdAt = new Date().toISOString()
): ModelProfile {
  const input = modelProfileCreateCommandSchema.parse(inputValue);
  if (!actorId.trim() || actorId.length > 128 || !Number.isFinite(Date.parse(createdAt))) {
    throw new ModelHubStoreError("INVALID_MODEL_PROFILE_ACTOR", "A valid creator and timestamp are required.");
  }
  if (!input.modelId.startsWith("ollama/") || input.modelId.length <= "ollama/".length) {
    throw new ModelHubStoreError("LOCAL_MODEL_REQUIRED", "Autonomous model profiles currently support installed local Ollama models only.");
  }

  const transaction = db.transaction(() => {
    const latest = db.prepare(
      "SELECT MAX(profile_version) AS version FROM model_profiles WHERE profile_id = ?"
    ).get(input.id) as Row | undefined;
    const version = Number(latest?.version ?? 0) + 1;
    const profile = modelProfileSchema.parse({
      ...input,
      version,
      createdAt,
      createdBy: actorId
    });
    db.prepare(`
      INSERT INTO model_profiles(profile_id, profile_version, profile_json, created_at, created_by)
      VALUES (?, ?, ?, ?, ?)
    `).run(profile.id, profile.version, JSON.stringify(profile), createdAt, actorId);
    return profile;
  });
  return transaction();
}

export function listModelProfiles(db: Database.Database, inputValue: unknown = {}): ModelProfile[] {
  const input = modelProfileListCommandSchema.parse(inputValue);
  const rows = db.prepare(`
    SELECT p.profile_json
    FROM model_profiles p
    JOIN (
      SELECT profile_id, MAX(profile_version) AS latest_version
      FROM model_profiles
      GROUP BY profile_id
    ) latest
      ON latest.profile_id = p.profile_id
      AND latest.latest_version = p.profile_version
    ORDER BY p.created_at DESC, p.profile_id ASC
    LIMIT ?
  `).all(input.limit) as Row[];
  return rows.map(row => modelProfileSchema.parse(JSON.parse(String(row.profile_json))));
}

export function assignAgentModelProfile(
  db: Database.Database,
  inputValue: unknown,
  actorId: string,
  createdAt = new Date().toISOString()
): ModelTaskAssignment {
  const input = modelTaskAssignmentCreateCommandSchema.parse(inputValue);
  if (!actorId.trim() || actorId.length > 128 || !Number.isFinite(Date.parse(createdAt))) {
    throw new ModelHubStoreError("INVALID_MODEL_ASSIGNMENT_ACTOR", "A valid assigning actor and timestamp are required.");
  }

  const transaction = db.transaction(() => {
    const profileRow = db.prepare(
      "SELECT profile_json FROM model_profiles WHERE profile_id = ? AND profile_version = ?"
    ).get(input.modelProfileId, input.modelProfileVersion) as Row | undefined;
    if (!profileRow) {
      throw new ModelHubStoreError("MODEL_PROFILE_NOT_FOUND", "The selected model profile version does not exist.");
    }
    const modelProfile = modelProfileSchema.parse(JSON.parse(String(profileRow.profile_json)));
    if (!modelProfile.taskTypes.includes(input.taskType)) {
      throw new ModelHubStoreError("MODEL_TASK_UNSUPPORTED", "The selected model profile is not configured for this task type.");
    }
    if (!modelProfile.modelId.startsWith("ollama/")) {
      throw new ModelHubStoreError("LOCAL_MODEL_REQUIRED", "Agent execution currently accepts local Ollama profiles only.");
    }

    const registered = getAgentProfile(db, input.scope.agentId);
    if (!registered || registered.currentLifecycle !== "active" ||
        registered.profile.scope.organizationId !== input.scope.organizationId ||
        !registered.profile.scope.ventureIds.includes(input.scope.ventureId)) {
      throw new ModelHubStoreError("AGENT_SCOPE_UNAVAILABLE", "Model assignments require an active agent in the exact organization and venture scope.");
    }

    const assignment = modelTaskAssignmentSchema.parse({
      ...input,
      createdAt,
      createdBy: actorId
    });
    db.prepare(`
      INSERT INTO agent_model_task_assignments(
        id, task_type, model_profile_id, model_profile_version,
        organization_id, venture_id, agent_id, created_at, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      randomUUID(),
      assignment.taskType,
      assignment.modelProfileId,
      assignment.modelProfileVersion,
      assignment.scope.organizationId,
      assignment.scope.ventureId,
      assignment.scope.agentId,
      assignment.createdAt,
      assignment.createdBy
    );
    return assignment;
  });
  return transaction();
}

export function listAgentModelAssignments(
  db: Database.Database,
  inputValue: unknown
): ModelTaskAssignment[] {
  const input = modelTaskAssignmentListCommandSchema.parse(inputValue);
  const rows = db.prepare(`
    SELECT * FROM agent_model_task_assignments a
    WHERE organization_id = ? AND venture_id = ? AND agent_id = ?
      AND rowid = (
        SELECT latest.rowid FROM agent_model_task_assignments latest
        WHERE latest.organization_id = a.organization_id
          AND latest.venture_id = a.venture_id
          AND latest.agent_id = a.agent_id
          AND latest.task_type = a.task_type
        ORDER BY latest.created_at DESC, latest.rowid DESC
        LIMIT 1
      )
    ORDER BY task_type ASC
  `).all(
    input.scope.organizationId,
    input.scope.ventureId,
    input.scope.agentId
  ) as Row[];
  return rows.map(row => modelTaskAssignmentSchema.parse({
    taskType: String(row.task_type),
    modelProfileId: String(row.model_profile_id),
    modelProfileVersion: Number(row.model_profile_version),
    scope: {
      organizationId: String(row.organization_id),
      ventureId: String(row.venture_id),
      agentId: String(row.agent_id)
    },
    createdAt: String(row.created_at),
    createdBy: String(row.created_by)
  }));
}

export function getModelProfileVersion(db: Database.Database, profileId: string, version: number): ModelProfile | null {
  const row = db.prepare("SELECT profile_json FROM model_profiles WHERE profile_id = ? AND profile_version = ?")
    .get(profileId, version) as Row | undefined;
  return row ? modelProfileSchema.parse(JSON.parse(String(row.profile_json))) : null;
}

export function resolveAgentModelProfile(
  db: Database.Database,
  inputValue: unknown
): ModelProfile | null {
  const input = modelTaskAssignmentResolveCommandSchema.parse(inputValue);
  const row = db.prepare(`
    SELECT p.profile_json
    FROM agent_model_task_assignments a
    JOIN model_profiles p
      ON p.profile_id = a.model_profile_id
      AND p.profile_version = a.model_profile_version
    WHERE a.organization_id = ? AND a.venture_id = ? AND a.agent_id = ?
      AND a.task_type = ?
    ORDER BY a.created_at DESC, a.rowid DESC
    LIMIT 1
  `).get(
    input.scope.organizationId,
    input.scope.ventureId,
    input.scope.agentId,
    input.taskType
  ) as Row | undefined;
  return row ? modelProfileSchema.parse(JSON.parse(String(row.profile_json))) : null;
}
