import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import Database from "better-sqlite3";
import test from "node:test";
import { initializeOrganizationStore } from "./organization-store.js";
import {
  assertProcedureApplicable,
  createProcedurePublicationRequest,
  decideProcedurePublication,
  listPendingProcedurePublicationRequests,
  listProcedurePublicationEvents,
  getProcedureVersion,
  listProcedureLifecycleEvents,
  listProcedureReviews,
  listProcedureVersions,
  initializeProcedureRegistry,
  ProcedureRegistryError,
  recordProcedureReview,
  registerProcedureVersion,
  transitionProcedureLifecycle
} from "./procedure-registry.js";

const timestamp = "2026-12-05T00:00:00.000Z";

function setup() {
  const db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  initializeOrganizationStore(db);
  initializeProcedureRegistry(db);
  return db;
}

function definition(organizationId = "founder") {
  const value = {
    organizationId,
    id: "engineering.release",
    version: "1.0.0",
    title: "Engineering release",
    domain: "engineering",
    ownerRole: "operations-manager",
    lifecycle: "draft",
    trigger: "A release candidate is ready",
    purpose: "Safely validate and release a software change",
    scope: "Founder organization software projects",
    exclusions: [],
    applicableRiskClasses: ["moderate", "high"],
    requiredInputContracts: ["release.candidate.v1"],
    preconditions: ["All required tests have results"],
    steps: [{
      id: "verify-release",
      order: 1,
      title: "Verify release",
      instructions: "Review tests and release evidence",
      responsibleRole: "release-reviewer",
      requiredSkillRefs: [],
      toolRefs: ["repository.read"],
      permissionRefs: ["repository.read"],
      outputContracts: ["release.verification.v1"],
      evidenceRequired: ["test-report"]
    }],
    acceptanceCriteria: [{
      id: "tests-passed",
      description: "Mandatory tests passed",
      mandatory: true,
      verificationMethod: "automated",
      evidenceType: "test_result"
    }],
    exceptionRules: ["Stop on failed mandatory tests"],
    recoveryPlan: "Return to planning and preserve the failed release candidate",
    evaluationSuiteRef: "evals.release-procedure.v1",
    createdBy: "founder",
    createdAt: timestamp,
    contentDigest: ""
  };
  const content = {
    organizationId: value.organizationId,
    id: value.id,
    version: value.version,
    title: value.title,
    domain: value.domain,
    ownerRole: value.ownerRole,
    trigger: value.trigger,
    purpose: value.purpose,
    scope: value.scope,
    exclusions: value.exclusions,
    applicableRiskClasses: value.applicableRiskClasses,
    requiredInputContracts: value.requiredInputContracts,
    preconditions: value.preconditions,
    steps: value.steps,
    acceptanceCriteria: value.acceptanceCriteria,
    exceptionRules: value.exceptionRules,
    recoveryPlan: value.recoveryPlan,
    evaluationSuiteRef: value.evaluationSuiteRef
  };
  return { ...value, contentDigest: createHash("sha256").update(JSON.stringify(content)).digest("hex") };
}

function publish(db: Database.Database, organizationId = "founder") {
  const created = registerProcedureVersion(db, definition(organizationId));
  recordProcedureReview(db, {
    organizationId,
    procedureId: created.definition.id,
    version: created.definition.version,
    reviewerId: "independent-reviewer",
    decision: "approved",
    checklistPassed: true,
    securityReviewPassed: true,
    reportRef: "artifact://procedure-review/release",
    findings: [],
    reviewedAt: timestamp
  });
  transitionProcedureLifecycle(db, {
    organizationId,
    procedureId: created.definition.id,
    version: created.definition.version,
    target: "reviewed",
    actorId: "independent-reviewer",
    reason: "Checklist passed",
    occurredAt: timestamp
  });
  transitionProcedureLifecycle(db, {
    organizationId,
    procedureId: created.definition.id,
    version: created.definition.version,
    target: "approved",
    actorId: "procedure-approver",
    reason: "Review and security checks passed",
    occurredAt: timestamp
  });
  const request = createProcedurePublicationRequest(db, {
    organizationId,
    ventureId: "sandbox",
    procedureId: created.definition.id,
    version: created.definition.version,
    reason: "Author requests publication after independent review",
    requestedBy: "founder",
    requestedAt: timestamp
  });
  return decideProcedurePublication(db, {
    organizationId,
    ventureId: "sandbox",
    requestId: request.id,
    decision: "approved",
    reason: "Independent human approved the exact procedure payload",
    actorId: "publication-approver",
    actorType: "human",
    occurredAt: timestamp
  }).procedure;
}

test("procedure versions are immutable and organization-scoped", () => {
  const db = setup();
  try {
    const created = registerProcedureVersion(db, definition());
    assert.equal(created.currentLifecycle, "draft");
    assert.equal(getProcedureVersion(db, "other-org", created.definition.id, created.definition.version), null);
    assert.throws(
      () => registerProcedureVersion(db, definition()),
      (error: unknown) => error instanceof ProcedureRegistryError && error.code === "PROCEDURE_VERSION_EXISTS"
    );
  } finally {
    db.close();
  }
});

test("procedure authors cannot review their own versions", () => {
  const db = setup();
  try {
    registerProcedureVersion(db, definition());
    assert.throws(
      () => recordProcedureReview(db, {
        organizationId: "founder",
        procedureId: "engineering.release",
        version: "1.0.0",
        reviewerId: "founder",
        decision: "approved",
        checklistPassed: true,
        securityReviewPassed: true,
        reportRef: "artifact://self-review",
        findings: [],
        reviewedAt: timestamp
      }),
      (error: unknown) => error instanceof ProcedureRegistryError && error.code === "INDEPENDENT_REVIEW_REQUIRED"
    );
  } finally {
    db.close();
  }
});

test("high-risk procedures require security review and human publication approval", () => {
  const db = setup();
  try {
    registerProcedureVersion(db, definition());
    recordProcedureReview(db, {
      organizationId: "founder",
      procedureId: "engineering.release",
      version: "1.0.0",
      reviewerId: "independent-reviewer",
      decision: "approved",
      checklistPassed: true,
      securityReviewPassed: false,
      reportRef: "artifact://review",
      findings: [],
      reviewedAt: timestamp
    });
    transitionProcedureLifecycle(db, {
      organizationId: "founder",
      procedureId: "engineering.release",
      version: "1.0.0",
      target: "reviewed",
      actorId: "independent-reviewer",
      reason: "Checklist passed",
      occurredAt: timestamp
    });
    assert.throws(
      () => transitionProcedureLifecycle(db, {
        organizationId: "founder",
        procedureId: "engineering.release",
        version: "1.0.0",
        target: "approved",
        actorId: "independent-reviewer",
        reason: "Reviewer cannot approve own review",
        occurredAt: timestamp
      }),
      (error: unknown) => error instanceof ProcedureRegistryError && error.code === "SEPARATION_OF_DUTIES_REQUIRED"
    );
    assert.throws(
      () => transitionProcedureLifecycle(db, {
        organizationId: "founder",
        procedureId: "engineering.release",
        version: "1.0.0",
        target: "approved",
        actorId: "approver",
        reason: "Approve",
        occurredAt: timestamp
      }),
      (error: unknown) => error instanceof ProcedureRegistryError && error.code === "SECURITY_REVIEW_REQUIRED"
    );
  } finally {
    db.close();
  }
});

test("only published procedures with matching risk and required criteria can classify operations", () => {
  const db = setup();
  try {
    const procedure = publish(db);
    assert.equal(procedure.currentLifecycle, "published");
    assertProcedureApplicable(db, "founder", "engineering.release", "1.0.0", "moderate", ["tests-passed"]);
    assert.throws(
      () => assertProcedureApplicable(db, "other-org", "engineering.release", "1.0.0", "moderate", ["tests-passed"]),
      (error: unknown) => error instanceof ProcedureRegistryError && error.code === "PROCEDURE_VERSION_NOT_FOUND"
    );
    assert.throws(
      () => assertProcedureApplicable(db, "founder", "engineering.release", "1.0.0", "critical", ["tests-passed"]),
      (error: unknown) => error instanceof ProcedureRegistryError && error.code === "PROCEDURE_RISK_MISMATCH"
    );
    assert.throws(
      () => assertProcedureApplicable(db, "founder", "engineering.release", "1.0.0", "moderate", []),
      (error: unknown) => error instanceof ProcedureRegistryError && error.code === "PROCEDURE_CRITERIA_MISSING"
    );
  } finally {
    db.close();
  }
});

test("procedure author and reviewer cannot publish, and publication requires a recorded exact-payload approval", () => {
  const db = setup();
  try {
    const created = registerProcedureVersion(db, definition());
    recordProcedureReview(db, {
      organizationId: "founder", procedureId: created.definition.id, version: created.definition.version,
      reviewerId: "independent-reviewer", decision: "approved", checklistPassed: true,
      securityReviewPassed: true, reportRef: "artifact://independent-review", findings: [], reviewedAt: timestamp
    });
    transitionProcedureLifecycle(db, {
      organizationId: "founder", procedureId: created.definition.id, version: created.definition.version,
      target: "reviewed", actorId: "independent-reviewer", reason: "Review complete", occurredAt: timestamp
    });
    transitionProcedureLifecycle(db, {
      organizationId: "founder", procedureId: created.definition.id, version: created.definition.version,
      target: "approved", actorId: "independent-approver", reason: "Approval complete", occurredAt: timestamp
    });
    const request = createProcedurePublicationRequest(db, {
      organizationId: "founder", ventureId: "sandbox", procedureId: created.definition.id,
      version: created.definition.version, reason: "Author requests publication", requestedBy: "founder", requestedAt: timestamp
    });
    for (const actorId of ["founder", "independent-reviewer"]) {
      assert.throws(
        () => transitionProcedureLifecycle(db, {
          organizationId: "founder", procedureId: created.definition.id, version: created.definition.version,
          target: "published", actorId, reason: "Attempt to publish", occurredAt: timestamp,
          guards: { humanApproval: true, publicationRequestId: request.id, publicationPayloadDigest: request.requestDigest }
        }),
        (error: unknown) => error instanceof ProcedureRegistryError && error.code === "SEPARATION_OF_DUTIES_REQUIRED"
      );
    }
    assert.throws(
      () => transitionProcedureLifecycle(db, {
        organizationId: "founder", procedureId: created.definition.id, version: created.definition.version,
        target: "published", actorId: "publication-approver", reason: "Direct publish", occurredAt: timestamp,
        guards: { humanApproval: true, publicationRequestId: request.id, publicationPayloadDigest: request.requestDigest }
      }),
      (error: unknown) => error instanceof ProcedureRegistryError && error.code === "HUMAN_APPROVAL_REQUIRED"
    );
    const published = decideProcedurePublication(db, {
      organizationId: "founder", ventureId: "sandbox", requestId: request.id,
      decision: "approved", reason: "Approved after reviewing the exact procedure payload",
      actorId: "publication-approver", actorType: "human", occurredAt: timestamp
    }).procedure;
    assert.equal(published.currentLifecycle, "published");
  } finally {
    db.close();
  }
});

test("lists immutable procedure versions with review and lifecycle history", () => {
  const db = setup();
  try {
    const published = publish(db);
    const versions = listProcedureVersions(db, "founder");
    assert.equal(versions.length, 1);
    assert.equal(versions[0]?.currentLifecycle, "published");
    const reviews = listProcedureReviews(db, "founder", published.definition.id, published.definition.version);
    assert.equal(reviews.length, 1);
    assert.equal(reviews[0]?.reviewerId, "independent-reviewer");
    const events = listProcedureLifecycleEvents(db, "founder", published.definition.id, published.definition.version);
    assert.deepEqual(events.map(event => event.toStatus), ["draft", "reviewed", "approved", "published"]);
  } finally {
    db.close();
  }
});

test("procedure versions cannot be registered against a nonexistent organization", () => {
  const db = setup();
  try {
    assert.throws(() => registerProcedureVersion(db, definition("missing-org")));
  } finally {
    db.close();
  }
});

test("publication approval is bound to an immutable exact procedure payload and an independent human", () => {
  const db = setup();
  try {
    const created = registerProcedureVersion(db, definition());
    recordProcedureReview(db, {
      organizationId: "founder",
      procedureId: created.definition.id,
      version: created.definition.version,
      reviewerId: "independent-reviewer",
      decision: "approved",
      checklistPassed: true,
      securityReviewPassed: true,
      reportRef: "artifact://independent-review",
      findings: [],
      reviewedAt: timestamp
    });
    transitionProcedureLifecycle(db, {
      organizationId: "founder", procedureId: created.definition.id, version: created.definition.version,
      target: "reviewed", actorId: "independent-reviewer", reason: "Review complete", occurredAt: timestamp
    });
    transitionProcedureLifecycle(db, {
      organizationId: "founder", procedureId: created.definition.id, version: created.definition.version,
      target: "approved", actorId: "independent-approver", reason: "Approval complete", occurredAt: timestamp
    });

    const request = createProcedurePublicationRequest(db, {
      organizationId: "founder",
      ventureId: "sandbox",
      procedureId: created.definition.id,
      version: created.definition.version,
      reason: "Author requests release of the approved SOP",
      requestedBy: "founder",
      requestedAt: timestamp
    });
    assert.equal(request.contentDigest, created.definition.contentDigest);
    assert.equal(request.requestDigest.length, 64);
    assert.equal(listPendingProcedurePublicationRequests(db, "founder", "sandbox", timestamp).length, 1);
    assert.throws(
      () => db.prepare("UPDATE procedure_publication_requests SET content_digest=? WHERE id=?").run("0".repeat(64), request.id),
      /immutable/
    );
    assert.throws(
      () => db.prepare("UPDATE procedure_publication_events SET reason=? WHERE request_id=?").run("Tampered", request.id),
      /append-only/
    );
    assert.throws(
      () => db.prepare("DELETE FROM procedure_publication_events WHERE request_id=?").run(request.id),
      /append-only/
    );
    assert.throws(
      () => decideProcedurePublication(db, {
        organizationId: "founder", ventureId: "sandbox", requestId: request.id,
        decision: "approved", reason: "Author self-approval", actorId: "founder", actorType: "founder", occurredAt: timestamp
      }),
      (error: unknown) => error instanceof ProcedureRegistryError && error.code === "SEPARATION_OF_DUTIES_REQUIRED"
    );
    assert.throws(
      () => decideProcedurePublication(db, {
        organizationId: "founder", ventureId: "sandbox", requestId: request.id,
        decision: "approved", reason: "Reviewer self-approval", actorId: "independent-reviewer", actorType: "human", occurredAt: timestamp
      }),
      (error: unknown) => error instanceof ProcedureRegistryError && error.code === "SEPARATION_OF_DUTIES_REQUIRED"
    );
    assert.throws(
      () => transitionProcedureLifecycle(db, {
        organizationId: "founder", procedureId: created.definition.id, version: created.definition.version,
        target: "published", actorId: "publication-approver", reason: "Direct publish attempt", occurredAt: timestamp,
        guards: { humanApproval: true, publicationRequestId: request.id, publicationPayloadDigest: request.requestDigest }
      }),
      (error: unknown) => error instanceof ProcedureRegistryError && error.code === "HUMAN_APPROVAL_REQUIRED"
    );
    const outcome = decideProcedurePublication(db, {
      organizationId: "founder", ventureId: "sandbox", requestId: request.id,
      decision: "approved", reason: "Approved after reviewing the exact procedure digest",
      actorId: "publication-approver", actorType: "human", occurredAt: timestamp
    });
    assert.equal(outcome.decision, "approved");
    assert.equal(outcome.procedure.currentLifecycle, "published");
    assert.equal(listPendingProcedurePublicationRequests(db, "founder", "sandbox", timestamp).length, 0);
    const publicationEvents = listProcedurePublicationEvents(db, "founder", "sandbox", created.definition.id, created.definition.version);
    assert.deepEqual(publicationEvents.map(event => event.status), ["pending", "approved", "published"]);
    assert.equal(publicationEvents[1]?.payloadDigest, request.requestDigest);
    assert.throws(
      () => decideProcedurePublication(db, {
        organizationId: "founder", ventureId: "sandbox", requestId: request.id,
        decision: "approved", reason: "Duplicate", actorId: "another-approver", actorType: "human", occurredAt: timestamp
      }),
      (error: unknown) => error instanceof ProcedureRegistryError && error.code === "PUBLICATION_REQUEST_ALREADY_DECIDED"
    );
  } finally {
    db.close();
  }
});

test("publication request creation recomputes and rejects a mismatched stored procedure digest", () => {
  const db = setup();
  try {
    const created = registerProcedureVersion(db, definition());
    db.exec("DROP TRIGGER procedure_versions_no_update");
    const row = db.prepare("SELECT definition_json FROM procedure_versions WHERE organization_id=? AND procedure_id=? AND version=?")
      .get("founder", created.definition.id, created.definition.version) as { definition_json: string };
    const tampered = JSON.parse(row.definition_json) as Record<string, unknown>;
    tampered.title = "Tampered title";
    db.prepare("UPDATE procedure_versions SET definition_json=? WHERE organization_id=? AND procedure_id=? AND version=?")
      .run(JSON.stringify(tampered), "founder", created.definition.id, created.definition.version);
    assert.throws(
      () => createProcedurePublicationRequest(db, {
        organizationId: "founder", ventureId: "sandbox", procedureId: created.definition.id,
        version: created.definition.version, reason: "Attempt to publish altered content",
        requestedBy: "founder", requestedAt: timestamp
      }),
      (error: unknown) => error instanceof ProcedureRegistryError && error.code === "PROCEDURE_CONTENT_DIGEST_MISMATCH"
    );
  } finally {
    db.close();
  }
});

test("rejected publication requests remain audited and require a new author request", () => {
  const db = setup();
  try {
    const created = registerProcedureVersion(db, definition());
    recordProcedureReview(db, {
      organizationId: "founder", procedureId: created.definition.id, version: created.definition.version,
      reviewerId: "independent-reviewer", decision: "approved", checklistPassed: true,
      securityReviewPassed: true, reportRef: "artifact://review", findings: [], reviewedAt: timestamp
    });
    transitionProcedureLifecycle(db, {
      organizationId: "founder", procedureId: created.definition.id, version: created.definition.version,
      target: "reviewed", actorId: "independent-reviewer", reason: "Reviewed", occurredAt: timestamp
    });
    transitionProcedureLifecycle(db, {
      organizationId: "founder", procedureId: created.definition.id, version: created.definition.version,
      target: "approved", actorId: "independent-approver", reason: "Approved", occurredAt: timestamp
    });
    assert.throws(
      () => createProcedurePublicationRequest(db, {
        organizationId: "founder", ventureId: "sandbox", procedureId: created.definition.id,
        version: created.definition.version, reason: "Not the author", requestedBy: "another-human", requestedAt: timestamp
      }),
      (error: unknown) => error instanceof ProcedureRegistryError && error.code === "PUBLICATION_REQUEST_AUTHOR_ONLY"
    );
    const first = createProcedurePublicationRequest(db, {
      organizationId: "founder", ventureId: "sandbox", procedureId: created.definition.id,
      version: created.definition.version, reason: "Initial publication request", requestedBy: "founder", requestedAt: timestamp
    });
    const rejected = decideProcedurePublication(db, {
      organizationId: "founder", ventureId: "sandbox", requestId: first.id,
      decision: "rejected", reason: "Clarify the recovery steps before publication",
      actorId: "publication-approver", actorType: "human", occurredAt: timestamp
    });
    assert.equal(rejected.decision, "rejected");
    assert.equal(rejected.procedure.currentLifecycle, "approved");
    assert.equal(listPendingProcedurePublicationRequests(db, "founder", "sandbox", timestamp).length, 0);
    const second = createProcedurePublicationRequest(db, {
      organizationId: "founder", ventureId: "sandbox", procedureId: created.definition.id,
      version: created.definition.version, reason: "Updated and ready for publication", requestedBy: "founder",
      requestedAt: "2026-12-05T01:00:00.000Z"
    });
    assert.notEqual(second.id, first.id);
    const history = listProcedurePublicationEvents(db, "founder", "sandbox", created.definition.id, created.definition.version);
    assert.deepEqual(history.map(event => event.status), ["pending", "rejected", "pending"]);
  } finally {
    db.close();
  }
});

test("publication requests expire and can be replaced after expiry", () => {
  const db = setup();
  try {
    const created = registerProcedureVersion(db, definition());
    recordProcedureReview(db, {
      organizationId: "founder", procedureId: created.definition.id, version: created.definition.version,
      reviewerId: "independent-reviewer", decision: "approved", checklistPassed: true,
      securityReviewPassed: true, reportRef: "artifact://review", findings: [], reviewedAt: timestamp
    });
    transitionProcedureLifecycle(db, {
      organizationId: "founder", procedureId: created.definition.id, version: created.definition.version,
      target: "reviewed", actorId: "independent-reviewer", reason: "Reviewed", occurredAt: timestamp
    });
    transitionProcedureLifecycle(db, {
      organizationId: "founder", procedureId: created.definition.id, version: created.definition.version,
      target: "approved", actorId: "independent-approver", reason: "Approved", occurredAt: timestamp
    });
    const first = createProcedurePublicationRequest(db, {
      organizationId: "founder", ventureId: "sandbox", procedureId: created.definition.id,
      version: created.definition.version, reason: "Initial request", requestedBy: "founder", requestedAt: timestamp
    });
    assert.equal(listPendingProcedurePublicationRequests(db, "founder", "sandbox", "2026-12-07T00:00:00.000Z").length, 0);
    assert.throws(
      () => decideProcedurePublication(db, {
        organizationId: "founder", ventureId: "sandbox", requestId: first.id,
        decision: "approved", reason: "Too late", actorId: "publication-approver", actorType: "human",
        occurredAt: "2026-12-07T00:00:00.000Z"
      }),
      (error: unknown) => error instanceof ProcedureRegistryError && error.code === "PUBLICATION_REQUEST_EXPIRED"
    );
    const second = createProcedurePublicationRequest(db, {
      organizationId: "founder", ventureId: "sandbox", procedureId: created.definition.id,
      version: created.definition.version, reason: "Replacement request", requestedBy: "founder",
      requestedAt: "2026-12-07T00:00:00.000Z"
    });
    assert.notEqual(second.id, first.id);
  } finally {
    db.close();
  }
});
