# Project-bound operation and agent assignment enforcement

Updated: 2026-12-14

## Change

Project IDs are now validated against the first-class project registry at two creation boundaries:

- `createOperation` rejects a project-scoped operation unless the referenced project exists, is active, and belongs to the exact organization and venture in the operation scope.
- `createAgentAssignment` applies the same invariant before assignment creation, in addition to requiring the agent profile to explicitly include the project ID in its allowed project scope.

Both checks occur inside their respective creation transactions. The runtime returns `PROJECT_SCOPE_UNAVAILABLE` for missing, archived or cross-scope project references. This prevents callers from manufacturing arbitrary project identifiers and treating them as valid isolation boundaries.

## Regression coverage authored

- Project assignment authorization test now creates a real project and confirms that an agent without explicit project membership is denied.
- Missing project references are rejected at assignment creation.
- Project-scoped worker fixtures create real project records and use their UUIDs consistently through operation, assignment, grant and run scopes.
- Runtime operation-filtering test creates two registered projects, verifies project-specific filtering, and rejects an operation referencing a missing project.

## Verification boundary

Tests are authored but have not been executed in this environment. No test, typecheck or build pass is claimed. Full clean-checkout verification remains required.

## Next

1. Apply the same registry invariant to any remaining project-scoped writes.
2. Complete native folder selection and private trusted root registration. Keep absolute paths inside the native host.
3. Implement the bounded read-only repository inspector and wire its adapter through the existing authorization and invocation broker.
