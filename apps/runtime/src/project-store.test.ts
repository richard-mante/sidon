import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { openRuntimeDatabase } from "./database.js";
import { createOrganization, createVenture } from "./organization-store.js";
import { createProject, listProjects, ProjectStoreError } from "./project-store.js";

test("project registry creates venture-scoped projects and records immutable creation history", () => {
  const directory = mkdtempSync(join(tmpdir(), "sidon-project-store-"));
  const db = openRuntimeDatabase(join(directory, "runtime.sqlite"));
  try {
    const scope = { organizationId: "founder", ventureId: "sandbox" };
    const project = createProject(db, {
      scope, name: "Repository Inspector", slug: "repository-inspector",
      description: "A bounded read-only project repository inspector."
    }, "founder:local", "2026-12-14T12:00:00.000Z");
    assert.equal(project.name, "Repository Inspector");
    assert.equal(project.organizationId, scope.organizationId);
    assert.equal(project.ventureId, scope.ventureId);
    assert.equal(project.status, "active");
    assert.deepEqual(listProjects(db, scope, "founder:local"), [project]);
    const events = db.prepare("SELECT event_type, actor_id FROM project_events WHERE project_id=?").all(project.id) as Array<{ event_type: string; actor_id: string }>;
    assert.deepEqual(events.map(event => ({ event_type: event.event_type, actor_id: event.actor_id })), [{ event_type: "created", actor_id: "founder:local" }]);
    assert.throws(() => db.prepare("UPDATE projects SET venture_id='other' WHERE id=?").run(project.id));
    assert.throws(() => db.prepare("DELETE FROM projects WHERE id=?").run(project.id));
    assert.throws(() => db.prepare("DELETE FROM project_events WHERE project_id=?").run(project.id));
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test("project slugs are unique within a venture but may be reused in another venture", () => {
  const directory = mkdtempSync(join(tmpdir(), "sidon-project-store-"));
  const db = openRuntimeDatabase(join(directory, "runtime.sqlite"));
  try {
    const firstScope = { organizationId: "founder", ventureId: "sandbox" };
    const first = createProject(db, { scope: firstScope, name: "Project Alpha", slug: "alpha" }, "founder:local");
    assert.throws(
      () => createProject(db, { scope: firstScope, name: "Project Duplicate", slug: "alpha" }, "founder:local"),
      (error: unknown) => error instanceof ProjectStoreError && error.code === "PROJECT_SLUG_EXISTS"
    );
    const organization = createOrganization(db, { name: "Second Studio", slug: "second-studio" }, { type: "founder", id: "founder:local" });
    const venture = createVenture(db, { organizationId: organization.id, name: "Second Venture", slug: "second-venture" }, { type: "founder", id: "founder:local" });
    const second = createProject(db, {
      scope: { organizationId: organization.id, ventureId: venture.id }, name: "Project Alpha", slug: "alpha"
    }, "founder:local");
    assert.notEqual(first.id, second.id);
    assert.equal(listProjects(db, firstScope, "founder:local").length, 1);
    assert.equal(listProjects(db, { organizationId: organization.id, ventureId: venture.id }, "founder:local").length, 1);
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test("project creation and discovery fail closed for actors without venture membership", () => {
  const directory = mkdtempSync(join(tmpdir(), "sidon-project-store-"));
  const db = openRuntimeDatabase(join(directory, "runtime.sqlite"));
  try {
    const scope = { organizationId: "founder", ventureId: "sandbox" };
    assert.throws(() => createProject(db, { scope, name: "Forbidden", slug: "forbidden" }, "agent:unassigned"), /not authorized for this venture/);
    assert.throws(() => listProjects(db, scope, "agent:unassigned"), /not authorized for this venture/);
    assert.deepEqual(listProjects(db, scope, "founder:local"), []);
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
