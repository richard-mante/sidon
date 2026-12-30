import assert from "node:assert/strict";
import Database from "better-sqlite3";
import test from "node:test";
import {
  getAgentProfile,
  listAgentProfiles,
  evaluateAgentProfile,
  activateAgentProfile,
  getSkillVersion,
  initializeAgentRegistry,
  recordSkillEvaluation,
  registerAgentProfile,
  registerSkillVersion,
  RegistryError,
  transitionAgentLifecycle,
  transitionSkillLifecycle
} from "./agent-registry.js";

const timestamp = "2026-12-05T00:00:00.000Z";
const digest = "b".repeat(64);

function setup() {
  const db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  initializeAgentRegistry(db);
  return db;
}

function skillInput() {
  return {
    id: "engineering.react-debugging",
    version: "1.0.0",
    name: "React debugging",
    description: "Diagnose and resolve React application defects",
    domain: "engineering",
    category: "specialist",
    lifecycle: "draft",
    competencies: ["component diagnosis", "state debugging"],
    inputContract: "engineering.issue.v1",
    outputContract: "engineering.patch-report.v1",
    procedureRefs: [],
    toolRefs: ["repository.read"],
    dependencyRefs: [],
    restrictions: ["No production deployment authority is implied"],
    evaluationSuiteRef: "evals.react-debugging.v1",
    provenance: [{ source: "SIDON-authored", license: "original", retrievedAt: timestamp }],
    contentDigest: digest,
    createdAt: timestamp
  };
}

function publishSkill(db: Database.Database) {
  const skill = registerSkillVersion(db, skillInput(), "founder", "Create first draft");
  recordSkillEvaluation(db, {
    skillId: skill.definition.id,
    skillVersion: skill.definition.version,
    suiteRef: skill.definition.evaluationSuiteRef,
    sampleSize: 12,
    passed: true,
    evaluatedAt: timestamp,
    evaluatorId: "evaluation-service",
    reportRef: "artifact://evaluation/react-debugging/1",
    limitations: []
  });
  transitionSkillLifecycle(db, {
    skillId: skill.definition.id,
    version: skill.definition.version,
    target: "evaluated",
    actorId: "evaluation-service",
    reason: "Evaluation passed",
    occurredAt: timestamp
  });
  transitionSkillLifecycle(db, {
    skillId: skill.definition.id,
    version: skill.definition.version,
    target: "approved",
    actorId: "reviewer",
    reason: "Independent review approved",
    occurredAt: timestamp,
    guards: {
      reviewerApproved: true,
      provenanceVerified: true,
      dependenciesCompatible: true
    }
  });
  return transitionSkillLifecycle(db, {
    skillId: skill.definition.id,
    version: skill.definition.version,
    target: "published",
    actorId: "registry",
    reason: "Publish approved skill",
    occurredAt: timestamp
  });
}

test("skill versions are immutable and cannot be overwritten", () => {
  const db = setup();
  try {
    const created = registerSkillVersion(db, skillInput(), "founder", "Create draft");
    assert.equal(created.currentLifecycle, "draft");
    assert.throws(
      () => registerSkillVersion(db, skillInput(), "founder", "Overwrite"),
      (error: unknown) => error instanceof RegistryError && error.code === "SKILL_VERSION_EXISTS"
    );
    assert.throws(() => db.prepare("UPDATE skill_versions SET content_digest=? WHERE skill_id=?").run("c".repeat(64), created.definition.id));
  } finally {
    db.close();
  }
});

test("a skill cannot be approved without a passing recorded evaluation", () => {
  const db = setup();
  try {
    const skill = registerSkillVersion(db, skillInput(), "founder", "Create draft");
    assert.throws(
      () => transitionSkillLifecycle(db, {
        skillId: skill.definition.id,
        version: skill.definition.version,
        target: "evaluated",
        actorId: "reviewer",
        reason: "Attempt without evaluation",
        occurredAt: timestamp
      }),
      (error: unknown) => error instanceof RegistryError && error.code === "EVALUATION_REQUIRED"
    );
  } finally {
    db.close();
  }
});

test("skill authors cannot evaluate or approve their own version", () => {
  const db = setup();
  try {
    const skill = registerSkillVersion(db, skillInput(), "founder", "Create draft");
    assert.throws(
      () => recordSkillEvaluation(db, {
        skillId: skill.definition.id,
        skillVersion: skill.definition.version,
        suiteRef: skill.definition.evaluationSuiteRef,
        sampleSize: 5,
        passed: true,
        evaluatedAt: timestamp,
        evaluatorId: "founder",
        reportRef: "artifact://evaluation/self",
        limitations: []
      }),
      (error: unknown) => error instanceof RegistryError && error.code === "INDEPENDENT_EVALUATION_REQUIRED"
    );
    recordSkillEvaluation(db, {
      skillId: skill.definition.id,
      skillVersion: skill.definition.version,
      suiteRef: skill.definition.evaluationSuiteRef,
      sampleSize: 5,
      passed: true,
      evaluatedAt: timestamp,
      evaluatorId: "evaluation-service",
      reportRef: "artifact://evaluation/independent",
      limitations: []
    });
    transitionSkillLifecycle(db, {
      skillId: skill.definition.id,
      version: skill.definition.version,
      target: "evaluated",
      actorId: "evaluation-service",
      reason: "Evaluation passed",
      occurredAt: timestamp
    });
    assert.throws(
      () => transitionSkillLifecycle(db, {
        skillId: skill.definition.id,
        version: skill.definition.version,
        target: "approved",
        actorId: "evaluation-service",
        reason: "Evaluator self-review",
        occurredAt: timestamp,
        guards: { reviewerApproved: true, provenanceVerified: true, dependenciesCompatible: true }
      }),
      (error: unknown) => error instanceof RegistryError && error.code === "INDEPENDENT_REVIEW_REQUIRED"
    );
    assert.throws(
      () => transitionSkillLifecycle(db, {
        skillId: skill.definition.id,
        version: skill.definition.version,
        target: "approved",
        actorId: "founder",
        reason: "Self approval",
        occurredAt: timestamp,
        guards: { reviewerApproved: true, provenanceVerified: true, dependenciesCompatible: true }
      }),
      (error: unknown) => error instanceof RegistryError && error.code === "INDEPENDENT_REVIEW_REQUIRED"
    );
  } finally {
    db.close();
  }
});

test("skill promotion uses recorded evaluation and review gates", () => {
  const db = setup();
  try {
    const published = publishSkill(db);
    assert.equal(published.currentLifecycle, "published");
    assert.equal(getSkillVersion(db, published.definition.id, published.definition.version)?.currentLifecycle, "published");
  } finally {
    db.close();
  }
});

test("agent profiles can only reference published skill versions", () => {
  const db = setup();
  try {
    const draft = registerSkillVersion(db, skillInput(), "founder", "Create draft");
    assert.throws(
      () => registerAgentProfile(db, {
        agentId: "agent:engineering",
        profileVersion: 1,
        name: "Engineering specialist",
        role: "software-engineering",
        lifecycle: "proposed",
        scope: { organizationId: "founder", ventureIds: ["sandbox"], projectIds: [] },
        skills: [{
          skillId: draft.definition.id,
          skillVersion: draft.definition.version,
          assignedAt: timestamp,
          assignedBy: "founder"
        }],
        knowledgeCollectionRefs: [],
        procedureRefs: [],
        toolRefs: ["repository.read"],
        permissionGrantRefs: [],
        learningObjectives: ["Improve debugging quality"],
        budgetPolicyRef: "budget:default",
        createdBy: "founder",
        createdAt: timestamp,
        updatedAt: timestamp
      }),
      (error: unknown) => error instanceof RegistryError && error.code === "SKILL_NOT_PUBLISHED"
    );
  } finally {
    db.close();
  }
});

test("agent activation requires evaluation and explicit authorization", () => {
  const db = setup();
  try {
    const published = publishSkill(db);
    registerAgentProfile(db, {
      agentId: "agent:engineering",
      profileVersion: 1,
      name: "Engineering specialist",
      role: "software-engineering",
      lifecycle: "proposed",
      mission: "Deliver safe, evidence-backed engineering improvements.",
      responsibilities: ["Diagnose and resolve approved engineering work."],
      scope: { organizationId: "founder", ventureIds: ["sandbox"], projectIds: [] },
      skills: [{
        skillId: published.definition.id,
        skillVersion: published.definition.version,
        assignedAt: timestamp,
        assignedBy: "founder"
      }],
      knowledgeCollectionRefs: [],
      procedureRefs: [],
      toolRefs: [],
      permissionGrantRefs: [],
      learningObjectives: ["Improve debugging quality"],
      budgetPolicyRef: "budget:default",
      createdBy: "founder",
      createdAt: timestamp,
      updatedAt: timestamp
    });
    transitionAgentLifecycle(db, {
      agentId: "agent:engineering",
      profileVersion: 1,
      target: "evaluating",
      actorId: "founder",
      reason: "Begin qualification",
      occurredAt: timestamp
    });
    assert.throws(
      () => transitionAgentLifecycle(db, {
        agentId: "agent:engineering",
        profileVersion: 1,
        target: "active",
        actorId: "founder",
        reason: "Activate",
        occurredAt: timestamp
      }),
      (error: unknown) => error instanceof RegistryError && error.code === "EVALUATION_REQUIRED"
    );
    const evaluation = evaluateAgentProfile(db, {
      agentId: "agent:engineering",
      profileVersion: 1,
      now: timestamp
    });
    assert.equal(evaluation.passed, true);
    assert.equal(evaluation.checks.find(check => check.id === "planning-model-route")?.blocking, false);
    const activated = activateAgentProfile(db, {
      agentId: "agent:engineering",
      profileVersion: 1,
      actorId: "founder",
      reason: "Founder approved the passing readiness evaluation.",
      now: timestamp
    });
    assert.equal(activated, "active");
    assert.equal(getAgentProfile(db, "agent:engineering")?.currentLifecycle, "active");
    const firstProfile = getAgentProfile(db, "agent:engineering", 1)?.profile;
    assert.ok(firstProfile);
    registerAgentProfile(db, { ...firstProfile, profileVersion: 2, lifecycle: "proposed" });
    assert.equal(getAgentProfile(db, "agent:engineering", 1)?.currentLifecycle, "active");
    assert.equal(getAgentProfile(db, "agent:engineering", 2)?.currentLifecycle, "proposed");
  } finally {
    db.close();
  }
});


test("agent readiness evaluation fails closed when required profile details are missing", () => {
  const db = setup();
  try {
    registerAgentProfile(db, {
      agentId: "agent:incomplete",
      profileVersion: 1,
      name: "Incomplete agent",
      role: "research-specialist",
      lifecycle: "proposed",
      scope: { organizationId: "founder", ventureIds: ["sandbox"], projectIds: [] },
      skills: [],
      knowledgeCollectionRefs: [],
      procedureRefs: [],
      toolRefs: [],
      permissionGrantRefs: [],
      learningObjectives: [],
      createdBy: "founder",
      createdAt: timestamp,
      updatedAt: timestamp
    });
    const evaluation = evaluateAgentProfile(db, {
      agentId: "agent:incomplete",
      profileVersion: 1,
      now: timestamp
    });
    assert.equal(evaluation.passed, false);
    assert.equal(evaluation.checks.find(check => check.id === "mission")?.passed, false);
    assert.equal(evaluation.checks.find(check => check.id === "responsibilities")?.passed, false);
    assert.throws(
      () => transitionAgentLifecycle(db, {
        agentId: "agent:incomplete",
        profileVersion: 1,
        target: "active",
        actorId: "founder",
        reason: "Attempt activation without passing evaluation",
        occurredAt: timestamp,
        guards: { evaluationPassed: true, authorized: true }
      }),
      (error: unknown) => error instanceof RegistryError && error.code === "EVALUATION_REQUIRED"
    );
    assert.throws(
      () => db.prepare(`
        INSERT INTO agent_lifecycle_events(
          id, agent_id, profile_version, from_status, to_status, actor_id, reason, guards_json, occurred_at
        ) VALUES ('activation-bypass', 'agent:incomplete', 1, 'evaluating', 'active', 'founder', 'Attempt direct SQL activation', '{}', ?)
      `).run(timestamp),
      /agent activation requires a passing readiness evaluation/
    );
  } finally {
    db.close();
  }
});

test("agent listing returns only the latest profile version within the selected venture", () => {
  const db = setup();
  try {
    const makeProfile = (agentId: string, profileVersion: number, ventureIds: string[]) => ({
      agentId,
      profileVersion,
      name: agentId,
      role: "research-specialist",
      lifecycle: "proposed" as const,
      scope: { organizationId: "org-1", ventureIds, projectIds: [] },
      skills: [],
      knowledgeCollectionRefs: [],
      procedureRefs: [],
      toolRefs: [],
      permissionGrantRefs: [],
      learningObjectives: ["Produce evidence-backed research"],
      budgetPolicyRef: "budget:default",
      createdBy: "founder",
      createdAt: timestamp,
      updatedAt: timestamp
    });

    registerAgentProfile(db, makeProfile("agent:research", 1, ["venture-a"]));
    registerAgentProfile(db, makeProfile("agent:research", 2, ["venture-a"]));
    registerAgentProfile(db, makeProfile("agent:marketing", 1, ["venture-b"]));

    const agents = listAgentProfiles(db, "org-1", "venture-a");
    assert.equal(agents.length, 1);
    assert.equal(agents[0]?.profile.agentId, "agent:research");
    assert.equal(agents[0]?.profile.profileVersion, 2);
    assert.equal(agents[0]?.currentLifecycle, "proposed");
    assert.deepEqual(listAgentProfiles(db, "org-1", "venture-b").map(({ profile }) => profile.agentId), ["agent:marketing"]);
    assert.deepEqual(listAgentProfiles(db, "org-other", "venture-a"), []);
  } finally {
    db.close();
  }
});


test("agent library template provenance is persisted and budget policy may be configured later", () => {
  const db = setup();
  try {
    const created = registerAgentProfile(db, {
      agentId: "sidon:research.market-analyst",
      profileVersion: 1,
      name: "Market Research Analyst",
      role: "market-research-analyst",
      lifecycle: "proposed",
      templateRef: { id: "research.market-analyst", version: "1.0.0" },
      mission: "Investigates markets using traceable evidence.",
      responsibilities: ["Market sizing", "Customer problem discovery"],
      scope: { organizationId: "org-1", ventureIds: ["venture-a"], projectIds: [] },
      skills: [],
      knowledgeCollectionRefs: [],
      procedureRefs: [],
      toolRefs: [],
      permissionGrantRefs: [],
      learningObjectives: ["Produce source-backed market research"],
      createdBy: "founder",
      createdAt: timestamp,
      updatedAt: timestamp
    });

    assert.deepEqual(created.templateRef, { id: "research.market-analyst", version: "1.0.0" });
    assert.equal(created.mission, "Investigates markets using traceable evidence.");
    assert.deepEqual(created.responsibilities, ["Market sizing", "Customer problem discovery"]);
    assert.equal(created.budgetPolicyRef, undefined);
    assert.equal(getAgentProfile(db, created.agentId)?.profile.mission, "Investigates markets using traceable evidence.");
    assert.deepEqual(getAgentProfile(db, created.agentId)?.profile.responsibilities, ["Market sizing", "Customer problem discovery"]);
    assert.deepEqual(getAgentProfile(db, created.agentId)?.profile.templateRef, {
      id: "research.market-analyst",
      version: "1.0.0"
    });
  } finally {
    db.close();
  }
});
