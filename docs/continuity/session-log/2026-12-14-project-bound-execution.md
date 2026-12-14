# Project-bound operation, assignment and lease enforcement

Updated: 2026-12-14

## Change

Project IDs are validated against the first-class project registry at the critical creation and execution boundaries:

- Operation creation rejects a project-scoped operation unless the referenced project exists, is active, and belongs to the exact organization and venture.
- Agent assignment creation applies the same invariant before assignment creation, in addition to requiring the agent profile to explicitly include the project ID.
- Agent run lease validation rechecks that the assigned project still exists, remains active, and remains in the exact organization and venture. This validation is shared by lease acquisition and heartbeat, so a project that becomes unavailable cannot receive a new lease or keep renewing an existing one.

These checks use the persisted project record rather than trusting caller-provided project ID strings.

## Regression coverage authored

- Assignment creation rejects a missing project reference.
- A real project does not grant an agent access unless its ID is explicitly included in the agent profile.
- Project-scoped worker fixtures create real project records and use their UUIDs through operation, assignment, grant and run scopes.
- Runtime operation-filtering tests create two registered projects and verify that filtering does not mix their operations.
- Runtime operation creation rejects missing project references.
- Lease acquisition rejects a project that has been archived after the run was queued and leaves the run queued.

## Verification boundary

Tests are authored but have not been executed in this environment. No test, typecheck or build pass is claimed. Full clean-checkout verification remains required.

## Next

1. Apply the project registry invariant to any remaining project-scoped writes.
2. Complete native folder selection and private trusted root registration. Keep absolute paths inside the native host.
3. Implement the bounded read-only repository inspector and wire its adapter through the existing authorization and invocation broker.
