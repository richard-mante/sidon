import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import {
  agentCapabilityProfileSchema,
  skillDefinitionSchema,
  skillEvaluationResultSchema,
  type AgentCapabilityProfile,
  type AgentLifecycle,
  type SkillDefinition,
  type SkillLifecycle,
  type SkillEvaluationResult
} from "@sidon/contracts";
import { getProcedureVersion } from "./procedure-registry.js";
import {
  evaluateAgentLifecycleTransition,
  evaluateSkillLifecycleTransition,
  type AgentActivationGuards,
  type SkillPromotionGuards
} from "@sidon/domain";

type Row = Record<string, unknown>;

export class RegistryError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "RegistryError";
  }
}

export type RegisteredSkill = {
  definition: SkillDefinition;
  currentLifecycle: SkillLifecycle;
};

export function initializeAgentRegistry(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS skill_versions (
      skill_id TEXT NOT NULL,
      version TEXT NOT NULL,
      definition_json TEXT NOT NULL,
      content_digest TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY(skill_id, version)
    );
    CREATE TABLE IF NOT EXISTS skill_lifecycle_events (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      skill_id TEXT NOT NULL,
      skill_version TEXT NOT NULL,
      from_status TEXT,
      to_status TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      guards_json TEXT NOT NULL,
      occurred_at TEXT NOT NULL,
      FOREIGN KEY(skill_id, skill_version) REFERENCES skill_versions(skill_id, version)
    );
    CREATE TABLE IF NOT EXISTS skill_evaluations (
      id TEXT PRIMARY KEY,
      skill_id TEXT NOT NULL,
      skill_version TEXT NOT NULL,
      suite_ref TEXT NOT NULL,
      sample_size INTEGER NOT NULL,
      passed INTEGER NOT NULL CHECK(passed IN (0, 1)),
      evaluator_id TEXT NOT NULL,
      report_ref TEXT NOT NULL,
      evaluated_at TEXT NOT NULL,
      result_json TEXT NOT NULL,
      FOREIGN KEY(skill_id, skill_version) REFERENCES skill_versions(skill_id, version)
    );
    CREATE TABLE IF NOT EXISTS agent_profiles (
      agent_id TEXT NOT NULL,
      profile_version INTEGER NOT NULL,
      profile_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY(agent_id, profile_version)
    );
    CREATE TABLE IF NOT EXISTS agent_skill_assignments (
      agent_id TEXT NOT NULL,
      profile_version INTEGER NOT NULL,
      skill_id TEXT NOT NULL,
      skill_version TEXT NOT NULL,
      assigned_by TEXT NOT NULL,
      assigned_at TEXT NOT NULL,
      PRIMARY KEY(agent_id, profile_version, skill_id, skill_version),
      FOREIGN KEY(agent_id, profile_version) REFERENCES agent_profiles(agent_id, profile_version),
      FOREIGN KEY(skill_id, skill_version) REFERENCES skill_versions(skill_id, version)
    );
    CREATE TABLE IF NOT EXISTS agent_lifecycle_events (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      agent_id TEXT NOT NULL,
      profile_version INTEGER NOT NULL,
      from_status TEXT,
      to_status TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      guards_json TEXT NOT NULL,
      occurred_at TEXT NOT NULL
    );
    CREATE TRIGGER IF NOT EXISTS skill_versions_no_update
      BEFORE UPDATE ON skill_versions BEGIN
        SELECT RAISE(ABORT, 'skill versions are immutable');
      END;
    CREATE TRIGGER IF NOT EXISTS skill_versions_no_delete
      BEFORE DELETE ON skill_versions BEGIN
        SELECT RAISE(ABORT, 'skill versions are immutable');
      END;
    CREATE TRIGGER IF NOT EXISTS agent_skill_assignments_no_update
      BEFORE UPDATE ON agent_skill_assignments BEGIN
        SELECT RAISE(ABORT, 'agent skill assignments are immutable');
      END;
    CREATE TRIGGER IF NOT EXISTS agent_skill_assignments_no_delete
      BEFORE DELETE ON agent_skill_assignments BEGIN
        SELECT RAISE(ABORT, 'agent skill assignments are immutable');
      END;
    CREATE TRIGGER IF NOT EXISTS skill_lifecycle_no_update
      BEFORE UPDATE ON skill_lifecycle_events BEGIN
        SELECT RAISE(ABORT, 'skill lifecycle history is append-only');
      END;
    CREATE TRIGGER IF NOT EXISTS skill_lifecycle_no_delete
      BEFORE DELETE ON skill_lifecycle_events BEGIN
        SELECT RAISE(ABORT, 'skill lifecycle history is append-only');
      END;
    CREATE TRIGGER IF NOT EXISTS skill_evaluations_no_update
      BEFORE UPDATE ON skill_evaluations BEGIN
        SELECT RAISE(ABORT, 'skill evaluations are append-only');
      END;
    CREATE TRIGGER IF NOT EXISTS skill_evaluations_no_delete
      BEFORE DELETE ON skill_evaluations BEGIN
        SELECT RAISE(ABORT, 'skill evaluations are append-only');
      END;
    CREATE TRIGGER IF NOT EXISTS agent_profiles_no_update
      BEFORE UPDATE ON agent_profiles BEGIN
        SELECT RAISE(ABORT, 'agent profile versions are immutable');
      END;
    CREATE TRIGGER IF NOT EXISTS agent_profiles_no_delete
      BEFORE DELETE ON agent_profiles BEGIN
        SELECT RAISE(ABORT, 'agent profile versions are immutable');
      END;
    CREATE TRIGGER IF NOT EXISTS agent_lifecycle_no_update
      BEFORE UPDATE ON agent_lifecycle_events BEGIN
        SELECT RAISE(ABORT, 'agent lifecycle history is append-only');
      END;
    CREATE TRIGGER IF NOT EXISTS agent_lifecycle_no_delete
      BEFORE DELETE ON agent_lifecycle_events BEGIN
        SELECT RAISE(ABORT, 'agent lifecycle history is append-only');
      END;
  `);
}

function latestSkillLifecycle(db: Database.Database, skillId: string, version: string): SkillLifecycle | null {
  const row = db.prepare(`
    SELECT to_status FROM skill_lifecycle_events
    WHERE skill_id = ? AND skill_version = ? ORDER BY sequence DESC LIMIT 1
  `).get(skillId, version) as Row | undefined;
  return row ? String(row.to_status) as SkillLifecycle : null;
}

function latestAgentLifecycle(db: Database.Database, agentId: string, profileVersion: number): AgentLifecycle | null {
  const row = db.prepare(`
    SELECT to_status FROM agent_lifecycle_events
    WHERE agent_id = ? AND profile_version = ? ORDER BY sequence DESC LIMIT 1
  `).get(agentId, profileVersion) as Row | undefined;
  return row ? String(row.to_status) as AgentLifecycle : null;
}

export function registerSkillVersion(
  db: Database.Database,
  inputValue: unknown,
  actorId: string,
  reason: string
): RegisteredSkill {
  const definition = skillDefinitionSchema.parse(inputValue);
  if (definition.lifecycle !== "discovered" && definition.lifecycle !== "draft") {
    throw new RegistryError("INVALID_INITIAL_SKILL_STATE", "A new skill version must begin as discovered or draft.");
  }
  const transaction = db.transaction(() => {
    const existing = db.prepare("SELECT 1 FROM skill_versions WHERE skill_id = ? AND version = ?")
      .get(definition.id, definition.version);
    if (existing) throw new RegistryError("SKILL_VERSION_EXISTS", "Skill versions are immutable and cannot be overwritten.");
    db.prepare(`
      INSERT INTO skill_versions(skill_id, version, definition_json, content_digest, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(definition.id, definition.version, JSON.stringify(definition), definition.contentDigest, actorId, definition.createdAt);
    db.prepare(`
      INSERT INTO skill_lifecycle_events(id, skill_id, skill_version, from_status, to_status, actor_id, reason, guards_json, occurred_at)
      VALUES (?, ?, ?, NULL, ?, ?, ?, '{}', ?)
    `).run(randomUUID(), definition.id, definition.version, definition.lifecycle, actorId, reason, definition.createdAt);
    return { definition, currentLifecycle: definition.lifecycle };
  });
  return transaction();
}

export function recordSkillEvaluation(db: Database.Database, inputValue: unknown): SkillEvaluationResult {
  const result = skillEvaluationResultSchema.parse(inputValue);
  const transaction = db.transaction(() => {
    const row = db.prepare("SELECT definition_json, created_by FROM skill_versions WHERE skill_id = ? AND version = ?")
      .get(result.skillId, result.skillVersion) as Row | undefined;
    if (!row) throw new RegistryError("SKILL_VERSION_NOT_FOUND", "The evaluated skill version does not exist.");
    const definition = JSON.parse(String(row.definition_json)) as SkillDefinition;
    if (String(row.created_by) === result.evaluatorId) throw new RegistryError("INDEPENDENT_EVALUATION_REQUIRED", "The skill author cannot evaluate their own skill version.");
    if (definition.evaluationSuiteRef !== result.suiteRef) {
      throw new RegistryError("EVALUATION_SUITE_MISMATCH", "The evaluation suite does not match the skill's declared suite.");
    }
    db.prepare(`
      INSERT INTO skill_evaluations(id, skill_id, skill_version, suite_ref, sample_size, passed, evaluator_id, report_ref, evaluated_at, result_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      randomUUID(), result.skillId, result.skillVersion, result.suiteRef, result.sampleSize,
      result.passed ? 1 : 0, result.evaluatorId, result.reportRef, result.evaluatedAt, JSON.stringify(result)
    );
    return result;
  });
  return transaction();
}

function latestSkillEvaluationPassed(db: Database.Database, skillId: string, version: string): boolean {
  const row = db.prepare(`
    SELECT passed FROM skill_evaluations
    WHERE skill_id = ? AND skill_version = ? ORDER BY rowid DESC LIMIT 1
  `).get(skillId, version) as Row | undefined;
  return row?.passed === 1;
}

export function transitionSkillLifecycle(
  db: Database.Database,
  input: {
    skillId: string;
    version: string;
    target: SkillLifecycle;
    actorId: string;
    reason: string;
    occurredAt: string;
    guards?: SkillPromotionGuards;
  }
): RegisteredSkill {
  const transaction = db.transaction(() => {
    const row = db.prepare("SELECT definition_json, created_by FROM skill_versions WHERE skill_id = ? AND version = ?")
      .get(input.skillId, input.version) as Row | undefined;
    if (!row) throw new RegistryError("SKILL_VERSION_NOT_FOUND", "The skill version does not exist.");
    const definition = JSON.parse(String(row.definition_json)) as SkillDefinition;
    const current = latestSkillLifecycle(db, input.skillId, input.version);
    if (!current) throw new RegistryError("SKILL_LIFECYCLE_MISSING", "The skill lifecycle record is missing.");
    if (input.target === "approved" && String(row.created_by) === input.actorId) {
      throw new RegistryError("INDEPENDENT_REVIEW_REQUIRED", "The skill author cannot approve their own skill version.");
    }
    if (input.target === "approved") {
      const evaluation = db.prepare("SELECT evaluator_id FROM skill_evaluations WHERE skill_id = ? AND skill_version = ? ORDER BY rowid DESC LIMIT 1").get(input.skillId, input.version) as Row | undefined;
      if (evaluation && String(evaluation.evaluator_id) === input.actorId) {
        throw new RegistryError("INDEPENDENT_REVIEW_REQUIRED", "The evaluator cannot approve the same skill version.");
      }
    }
    const guards: SkillPromotionGuards = {
      ...input.guards,
      evaluationPassed: latestSkillEvaluationPassed(db, input.skillId, input.version)
    };
    const check = evaluateSkillLifecycleTransition(current, input.target, definition.category, guards);
    if (!check.allowed) throw new RegistryError(check.code, check.message);
    db.prepare(`
      INSERT INTO skill_lifecycle_events(id, skill_id, skill_version, from_status, to_status, actor_id, reason, guards_json, occurred_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      randomUUID(), input.skillId, input.version, current, input.target,
      input.actorId, input.reason, JSON.stringify(guards), input.occurredAt
    );
    return { definition, currentLifecycle: input.target };
  });
  return transaction();
}

export function registerAgentProfile(
  db: Database.Database,
  inputValue: unknown
): AgentCapabilityProfile {
  const profile = agentCapabilityProfileSchema.parse(inputValue);
  if (profile.lifecycle !== "proposed") {
    throw new RegistryError("INVALID_INITIAL_AGENT_STATE", "A new agent profile must begin in proposed state.");
  }
  const transaction = db.transaction(() => {
    const existing = db.prepare("SELECT 1 FROM agent_profiles WHERE agent_id = ? AND profile_version = ?")
      .get(profile.agentId, profile.profileVersion);
    if (existing) throw new RegistryError("AGENT_PROFILE_EXISTS", "Agent profile versions are immutable.");
    for (const assignment of profile.skills) {
      const skill = db.prepare(`
        SELECT definition_json FROM skill_versions WHERE skill_id = ? AND version = ?
      `).get(assignment.skillId, assignment.skillVersion) as Row | undefined;
      if (!skill) throw new RegistryError("SKILL_VERSION_NOT_FOUND", "An assigned skill version does not exist.");
      const lifecycle = latestSkillLifecycle(db, assignment.skillId, assignment.skillVersion);
      if (lifecycle !== "published" && lifecycle !== "monitored") {
        throw new RegistryError("SKILL_NOT_PUBLISHED", "Agents may only be assigned published or monitored skill versions.");
      }
    }
    for (const procedureRef of profile.procedureRefs) {
      const procedure = getProcedureVersion(db, profile.scope.organizationId, procedureRef.id, procedureRef.version);
      if (!procedure) throw new RegistryError("PROCEDURE_VERSION_NOT_FOUND", "An assigned procedure version does not exist in this organization.");
      if (procedure.currentLifecycle !== "published" && procedure.currentLifecycle !== "monitored") {
        throw new RegistryError("PROCEDURE_NOT_PUBLISHED", "Agents may only reference published or monitored procedures.");
      }
    }
    db.prepare(`
      INSERT INTO agent_profiles(agent_id, profile_version, profile_json, created_at)
      VALUES (?, ?, ?, ?)
    `).run(profile.agentId, profile.profileVersion, JSON.stringify(profile), profile.createdAt);
    for (const assignment of profile.skills) {
      db.prepare(`
        INSERT INTO agent_skill_assignments(agent_id, profile_version, skill_id, skill_version, assigned_by, assigned_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(profile.agentId, profile.profileVersion, assignment.skillId, assignment.skillVersion, assignment.assignedBy, assignment.assignedAt);
    }
    db.prepare(`
      INSERT INTO agent_lifecycle_events(id, agent_id, profile_version, from_status, to_status, actor_id, reason, guards_json, occurred_at)
      VALUES (?, ?, ?, NULL, 'proposed', ?, 'Profile registered', '{}', ?)
    `).run(randomUUID(), profile.agentId, profile.profileVersion, profile.createdBy, profile.createdAt);
    return profile;
  });
  return transaction();
}

export function transitionAgentLifecycle(
  db: Database.Database,
  input: {
    agentId: string;
    profileVersion: number;
    target: AgentLifecycle;
    actorId: string;
    reason: string;
    occurredAt: string;
    guards?: AgentActivationGuards;
  }
): AgentLifecycle {
  const transaction = db.transaction(() => {
    const profile = db.prepare("SELECT 1 FROM agent_profiles WHERE agent_id = ? AND profile_version = ?")
      .get(input.agentId, input.profileVersion);
    if (!profile) throw new RegistryError("AGENT_NOT_FOUND", "The agent profile does not exist.");
    const current = latestAgentLifecycle(db, input.agentId, input.profileVersion);
    if (!current) throw new RegistryError("AGENT_LIFECYCLE_MISSING", "The agent lifecycle record is missing.");
    const guards = input.guards ?? {};
    const check = evaluateAgentLifecycleTransition(current, input.target, guards);
    if (!check.allowed) throw new RegistryError(check.code, check.message);
    db.prepare(`
      INSERT INTO agent_lifecycle_events(id, agent_id, profile_version, from_status, to_status, actor_id, reason, guards_json, occurred_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(randomUUID(), input.agentId, input.profileVersion, current, input.target, input.actorId, input.reason, JSON.stringify(guards), input.occurredAt);
    return input.target;
  });
  return transaction();
}

export function getAgentProfile(
  db: Database.Database,
  agentId: string,
  profileVersion?: number
): { profile: AgentCapabilityProfile; currentLifecycle: AgentLifecycle } | null {
  const row = profileVersion === undefined
    ? db.prepare("SELECT profile_json FROM agent_profiles WHERE agent_id = ? ORDER BY profile_version DESC LIMIT 1").get(agentId) as Row | undefined
    : db.prepare("SELECT profile_json FROM agent_profiles WHERE agent_id = ? AND profile_version = ?").get(agentId, profileVersion) as Row | undefined;
  if (!row) return null;
  const profile = agentCapabilityProfileSchema.parse(JSON.parse(String(row.profile_json)));
  const currentLifecycle = latestAgentLifecycle(db, agentId, profile.profileVersion);
  if (!currentLifecycle) throw new RegistryError("AGENT_LIFECYCLE_MISSING", "The agent lifecycle record is missing.");
  return { profile, currentLifecycle };
}

export function getSkillVersion(
  db: Database.Database,
  skillId: string,
  version: string
): RegisteredSkill | null {
  const row = db.prepare("SELECT definition_json FROM skill_versions WHERE skill_id = ? AND version = ?")
    .get(skillId, version) as Row | undefined;
  if (!row) return null;
  const definition = skillDefinitionSchema.parse(JSON.parse(String(row.definition_json)));
  const currentLifecycle = latestSkillLifecycle(db, skillId, version);
  if (!currentLifecycle) throw new RegistryError("SKILL_LIFECYCLE_MISSING", "The skill lifecycle record is missing.");
  return { definition, currentLifecycle };
}


export type RegisteredAgent = {
  profile: AgentCapabilityProfile;
  currentLifecycle: AgentLifecycle;
};

export function listAgentProfiles(
  db: Database.Database,
  organizationId: string,
  ventureId: string,
  limit = 50
): RegisteredAgent[] {
  const rows = db.prepare(`
    SELECT profile_json FROM agent_profiles profiles
    WHERE profile_version = (
      SELECT MAX(latest.profile_version) FROM agent_profiles latest
      WHERE latest.agent_id = profiles.agent_id
    )
    ORDER BY created_at DESC
  `).all() as Row[];

  return rows.flatMap((row) => {
    const profile = agentCapabilityProfileSchema.parse(JSON.parse(String(row.profile_json)));
    if (profile.scope.organizationId !== organizationId || !profile.scope.ventureIds.includes(ventureId)) return [];
    const currentLifecycle = latestAgentLifecycle(db, profile.agentId, profile.profileVersion);
    if (!currentLifecycle) throw new RegistryError("AGENT_LIFECYCLE_MISSING", "The agent lifecycle record is missing.");
    return [{ profile, currentLifecycle }];
  }).slice(0, limit);
}
