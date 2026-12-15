# Project-bound agent assignment enforcement

Updated: 2026-12-14

## Change

Agent assignment creation now verifies that an optional project scope resolves to an existing, active project whose organization and venture exactly match the assignment scope.

The check occurs inside the assignment creation transaction before the operation/profile checks and before the assignment record or its event can be written. Missing, archived, cross-venture or cross-organization project references are rejected with `PROJECT_SCOPE_UNAVAILABLE`.

This closes a gap left by the first-class project metadata registry: project IDs were previously accepted as opaque scope strings even though assignment and run authorization treated them as project boundaries.

## Regression coverage authored

- Project-scoped assignment still rejects a real project when the agent profile does not explicitly include that project's ID.
- Assignment creation rejects a project ID that does not resolve to an active project in the requested organization and venture.
- Existing project-scoped run-worker fixtures now create real project records and pass their UUIDs through operation, assignment, grant and worker scopes. The authorized fixture explicitly includes the real project ID in the agent profile; denied fixtures do not.

## Verification boundary

Tests are authored but have not been executed in this environment. No test, typecheck or build pass is claimed. A clean checkout verification remains a required completion gate.

## Next

Extend the same project-existence/scope invariant to operation creation and any other persisted project-scoped records, then complete native folder selection and private trusted root registration. A project ID alone must never imply filesystem access.
