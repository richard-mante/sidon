import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import {
  agentCapabilityProfileSchema,
  skillDefinitionSchema,
  skillEvaluationResultSchema,
  agentEvaluationResultSchema,
  type AgentEvaluationResult,
  type AgentCapabilityProfile,
  type AgentLifecycle,
  type SkillDefinition,
  type SkillLifecycle,
  type SkillEvaluationResult
} from "@sidon/contracts";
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
  initializeAgentEvaluationStore(db);
}

export function initializeAgentEvaluationStore(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS agent_evaluations (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      agent_id TEXT NOT NULL,
      profile_version INTEGER NOT NULL,
      suite_ref TEXT NOT NULL,
      passed INTEGER NOT NULL CHECK(passed IN (0, 1)),
      evaluator_id TEXT NOT NULL,
      report_ref TEXT NOT NULL,
      evaluated_at TEXT NOT NULL,
      result_json TEXT NOT NULL,
      FOREIGN KEY(agent_id, profile_version) REFERENCES agent_profiles(agent_id, profile_version)
    );
    CREATE INDEX IF NOT EXISTS agent_evaluations_latest_idx
      ON agent_evaluations(agent_id, profile_version, sequence DESC);
    CREATE TRIGGER IF NOT EXISTS agent_evaluations_no_update
      BEFORE UPDATE ON agent_evaluations BEGIN
        SELECT RAISE(ABORT, 'agent evaluations are append-only');
      END;
    CREATE TRIGGER IF NOT EXISTS agent_evaluations_no_delete
      BEFORE DELETE ON agent_evaluations BEGIN
        SELECT RAISE(ABORT, 'agent evaluations are append-only');
      END;
    CREATE TRIGGER IF NOT EXISTS agent_lifecycle_active_requires_evaluation
      BEFORE INSERT ON agent_lifecycle_events
      WHEN NEW.to_status = 'active' AND NOT EXISTS (
        SELECT 1 FROM agent_evaluations e
        WHERE e.agent_id = NEW.agent_id
          AND e.profile_version = NEW.profile_version
          AND e.sequence = (
            SELECT MAX(latest.sequence) FROM agent_evaluations latest
            WHERE latest.agent_id = NEW.agent_id AND latest.profile_version = NEW.profile_version
          )
          AND e.passed = 1
      )
      BEGIN
        SELECT RAISE(ABORT, 'agent activation requires a passing readiness evaluation');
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
    if (input.target === "active") {
      const evaluation = getLatestAgentEvaluation(db, input.agentId, input.profileVersion);
      if (!evaluation?.passed) {
        throw new RegistryError("EVALUATION_REQUIRED", "A passing, persisted agent readiness evaluation is required before activation.");
      }
    }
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

export function getLatestAgentEvaluation(
  db: Database.Database,
  agentId: string,
  profileVersion: number
): AgentEvaluationResult | null {
  const row = db.prepare(`
    SELECT result_json FROM agent_evaluations
    WHERE agent_id = ? AND profile_version = ?
    ORDER BY sequence DESC LIMIT 1
  `).get(agentId, profileVersion) as Row | undefined;
  return row ? agentEvaluationResultSchema.parse(JSON.parse(String(row.result_json))) : null;
}

export function recordAgentEvaluation(db: Database.Database, inputValue: unknown): AgentEvaluationResult {
  const evaluation = agentEvaluationResultSchema.parse(inputValue);
  const profileRow = db.prepare("SELECT profile_json FROM agent_profiles WHERE agent_id = ? AND profile_version = ?")
    .get(evaluation.agentId, evaluation.profileVersion) as Row | undefined;
  if (!profileRow) throw new RegistryError("AGENT_NOT_FOUND", "The agent profile does not exist.");
  const profile = agentCapabilityProfileSchema.parse(JSON.parse(String(profileRow.profile_json)));
  if (evaluation.evaluatorId === profile.createdBy) {
    throw new RegistryError("INDEPENDENT_EVALUATION_REQUIRED", "The agent profile creator cannot evaluate their own profile.");
  }
  if (latestAgentLifecycle(db, evaluation.agentId, evaluation.profileVersion) !== "evaluating") {
    throw new RegistryError("AGENT_NOT_EVALUATING", "Agent readiness can only be recorded while the profile is evaluating.");
  }
  db.prepare(`
    INSERT INTO agent_evaluations(
      id, agent_id, profile_version, suite_ref, passed, evaluator_id, report_ref, evaluated_at, result_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    evaluation.id,
    evaluation.agentId,
    evaluation.profileVersion,
    evaluation.suiteRef,
    evaluation.passed ? 1 : 0,
    evaluation.evaluatorId,
    evaluation.reportRef,
    evaluation.evaluatedAt,
    JSON.stringify(evaluation)
  );
  return evaluation;
}

const readinessEvaluatorId = "sidon:agent-readiness-evaluator";
const readinessSuiteRef = "sidon.agent-readiness.v1";
const supportedAgentToolRefs = new Set(["repository.read", "repository.inventory"]);

export function evaluateAgentProfile(
  db: Database.Database,
  input: { agentId: string; profileVersion: number; now?: string }
): AgentEvaluationResult {
  const now = input.now ?? new Date().toISOString();
  if (!Number.isFinite(Date.parse(now))) throw new RegistryError("INVALID_EVALUATION_TIME", "A valid evaluation timestamp is required.");
  const registered = getAgentProfile(db, input.agentId, input.profileVersion);
  if (!registered) throw new RegistryError("AGENT_NOT_FOUND", "The agent profile does not exist.");
  if (registered.currentLifecycle === "active") throw new RegistryError("AGENT_ALREADY_ACTIVE", "An active agent does not need an activation evaluation.");
  if (registered.currentLifecycle === "retired") throw new RegistryError("AGENT_RETIRED", "A retired agent profile cannot be reactivated.");
  if (registered.currentLifecycle === "proposed" || registered.currentLifecycle === "suspended") {
    transitionAgentLifecycle(db, {
      agentId: input.agentId,
      profileVersion: input.profileVersion,
      target: "evaluating",
      actorId: readinessEvaluatorId,
      reason: "Begin automated agent readiness evaluation.",
      occurredAt: now
    });
  }

  const profile = registered.profile;
  const checks: AgentEvaluationResult["checks"] = [];
  const addCheck = (id: string, label: string, passed: boolean, blocking: boolean, detail: string) => {
    checks.push({ id, label, passed, blocking, detail });
  };

  addCheck("venture-scope", "Venture scope", profile.scope.ventureIds.length === 1, true,
    profile.scope.ventureIds.length === 1 ? "The profile is scoped to one venture." : "The current readiness evaluator requires one venture per agent profile; create separate profiles for separate ventures.");
  addCheck("mission", "Mission", Boolean(profile.mission?.trim()), true,
    profile.mission?.trim() ? "A mission is defined." : "Add a clear mission before activating this agent.");
  addCheck("responsibilities", "Responsibilities", Boolean(profile.responsibilities?.length), true,
    profile.responsibilities?.length ? "At least one responsibility is defined." : "Define at least one responsibility.");
  addCheck("learning-objectives", "Learning objectives", profile.learningObjectives.length > 0, true,
    profile.learningObjectives.length ? "Learning objectives are recorded." : "Add at least one learning objective.");

  const invalidSkills = profile.skills.filter(skill => {
    const registeredSkill = getSkillVersion(db, skill.skillId, skill.skillVersion);
    return !registeredSkill || !["published", "monitored"].includes(registeredSkill.currentLifecycle);
  });
  addCheck("skills", "Assigned skills", invalidSkills.length === 0, true,
    invalidSkills.length ? `These skill versions are unavailable or unpublished: ${invalidSkills.map(skill => skill.skillId + "@" + skill.skillVersion).join(", ")}.`
      : "All assigned skill versions are published or monitored.");

  const unsupportedTools = profile.toolRefs.filter(toolRef => !supportedAgentToolRefs.has(toolRef));
  addCheck("tool-capabilities", "Tool capabilities", unsupportedTools.length === 0, true,
    unsupportedTools.length ? `Unsupported agent tools: ${unsupportedTools.join(", ")}. Only governed repository read and inventory tools are currently supported.`
      : "All requested tools are within the currently supported read-only capability set.");

  const repositoryTools = profile.toolRefs.filter(toolRef => toolRef === "repository.read" || toolRef === "repository.inventory");
  const permissionStoreAvailable = Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'permission_grants'").get()) && Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'permission_grant_events'").get());
  const validGrantDetails: Array<{ projectId: string; toolRefs: string[] }> = [];
  const invalidGrantRefs: string[] = [];
  if (profile.permissionGrantRefs.length > 0) {
    for (const grantId of profile.permissionGrantRefs) {
      const rows = permissionStoreAvailable
        ? db.prepare("SELECT version, grant_json FROM permission_grants WHERE id = ? AND organization_id = ? AND venture_id = ? ORDER BY version DESC LIMIT 1")
            .all(grantId, profile.scope.organizationId, profile.scope.ventureIds[0]) as Array<{ version: number; grant_json: string }>
        : [];
      let valid = false;
      for (const row of rows) {
        let grant: {
          subjectType: string; subjectId: string; effect: string;
          scope: { organizationId: string; ventureId: string; projectId?: string };
          toolRefs: string[]; expiresAt: string;
        };
        try {
          grant = JSON.parse(row.grant_json) as typeof grant;
        } catch {
          continue;
        }
        const latest = db.prepare(
          "SELECT event_type FROM permission_grant_events WHERE grant_id = ? AND grant_version = ? ORDER BY sequence DESC LIMIT 1"
        ).get(grantId, row.version) as { event_type: string } | undefined;
        const active = latest?.event_type === "issued" && Date.parse(grant.expiresAt) > Date.parse(now);
        if (active && grant.effect === "allow" && grant.subjectType === "agent" && grant.subjectId === profile.agentId &&
            grant.scope.organizationId === profile.scope.organizationId &&
            grant.scope.ventureId === profile.scope.ventureIds[0] &&
            Boolean(grant.scope.projectId) && profile.scope.projectIds.includes(grant.scope.projectId!) &&
            repositoryTools.every(toolRef => grant.toolRefs.includes(toolRef))) {
          valid = true;
          validGrantDetails.push({ projectId: grant.scope.projectId!, toolRefs: grant.toolRefs });
        }
      }
      if (!valid) invalidGrantRefs.push(grantId);
    }
  }

  let repositoryGrantsPassed = invalidGrantRefs.length === 0;
  if (repositoryTools.length > 0) {
    repositoryGrantsPassed = repositoryGrantsPassed &&
      profile.scope.projectIds.length > 0 &&
      profile.scope.projectIds.every(projectId => validGrantDetails.some(grant =>
        grant.projectId === projectId && repositoryTools.every(toolRef => grant.toolRefs.includes(toolRef))
      ));
  }
  addCheck("permission-grants", "Permission grants", repositoryGrantsPassed, true,
    repositoryGrantsPassed
      ? "All requested permission grants are active and match this agent's exact project scope."
      : "Every requested permission must have an active, matching grant; repository tools require coverage for every scoped project.");

  const modelRoutingAvailable = Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'agent_model_task_assignments'").get());
  const hasPlanningRoute = modelRoutingAvailable && Boolean(db.prepare(`
    SELECT 1 FROM agent_model_task_assignments
    WHERE organization_id = ? AND venture_id = ? AND agent_id = ? AND task_type = 'planning'
    LIMIT 1
  `).get(profile.scope.organizationId, profile.scope.ventureIds[0], profile.agentId));
  addCheck("planning-model-route", "Planning model route", hasPlanningRoute, false,
    hasPlanningRoute ? "A local planning model profile is assigned." : "No planning model route is assigned yet. Configure a local Ollama profile after activation; runs will remain unavailable until then.");

  const passed = checks.filter(check => check.blocking).every(check => check.passed);
  const id = randomUUID();
  return recordAgentEvaluation(db, {
    id,
    agentId: profile.agentId,
    profileVersion: profile.profileVersion,
    suiteRef: readinessSuiteRef,
    passed,
    checks,
    evaluatedAt: now,
    evaluatorId: readinessEvaluatorId,
    reportRef: `sidon:agent-evaluation:${id}`,
    limitations: checks.filter(check => !check.passed).map(check => check.detail)
  });
}

export function activateAgentProfile(
  db: Database.Database,
  input: { agentId: string; profileVersion: number; actorId: string; reason: string; now?: string }
): AgentLifecycle {
  const now = input.now ?? new Date().toISOString();
  if (!input.reason.trim() || input.reason.length > 500 || !Number.isFinite(Date.parse(now))) {
    throw new RegistryError("ACTIVATION_REASON_REQUIRED", "Activation requires a reason of 1–500 characters and a valid timestamp.");
  }
  const evaluation = getLatestAgentEvaluation(db, input.agentId, input.profileVersion);
  if (!evaluation?.passed) {
    throw new RegistryError("EVALUATION_REQUIRED", "A passing, persisted agent readiness evaluation is required before activation.");
  }
  if (latestAgentLifecycle(db, input.agentId, input.profileVersion) !== "evaluating") {
    throw new RegistryError("AGENT_NOT_EVALUATING", "Only an evaluated agent profile awaiting founder activation can be activated.");
  }
  return transitionAgentLifecycle(db, {
    agentId: input.agentId,
    profileVersion: input.profileVersion,
    target: "active",
    actorId: input.actorId,
    reason: input.reason,
    occurredAt: now,
    guards: { evaluationPassed: true, authorized: true }
  });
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
  latestEvaluation?: AgentEvaluationResult;
  hasPlanningModelRoute?: boolean;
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
    const latestEvaluation = getLatestAgentEvaluation(db, profile.agentId, profile.profileVersion);
    const modelRoutingAvailable = Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'agent_model_task_assignments'").get());
    const hasPlanningModelRoute = modelRoutingAvailable && Boolean(db.prepare(`
      SELECT 1 FROM agent_model_task_assignments
      WHERE organization_id = ? AND venture_id = ? AND agent_id = ? AND task_type = 'planning'
      LIMIT 1
    `).get(profile.scope.organizationId, profile.scope.ventureIds[0], profile.agentId));
    return [{
      profile,
      currentLifecycle,
      hasPlanningModelRoute,
      ...(latestEvaluation ? { latestEvaluation } : {})
    }];
  }).slice(0, limit);
}
