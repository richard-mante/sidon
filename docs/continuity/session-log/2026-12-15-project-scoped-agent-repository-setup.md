# Session log: project-scoped agent repository setup

Date: 2026-12-15

## Baseline

Continued the stacked local repository research work from PR #188.

## Implemented

- Agent creation now accepts explicit project IDs and the runtime verifies every selected project is active in the same venture.
- Project scope is immutable on the created agent profile.
- The desktop agent creation form can select project scopes.
- The operations form can create project-scoped operations.
- Assignment creation is bound to the linked operation's project scope; the UI no longer allows a mismatched project selection.
- The assignment form lists registered active repository roots for the operation's project and attaches selected root ID/version references to assignment input refs.
- Founder-only repository access toggle creates per-project permission grants limited to `repository.inventory` and `repository.read`, local environment, low risk, and a 90-day expiry.
- The agent profile records the read-only tool refs and generated permission grant refs. The assignment UI pre-populates these refs but keeps assignment-level selection separate.
- Runtime checks project-read permission for project-scoped agent creation, operation creation and assignment creation.
- Tests cover project scope validation, repository grant persistence and founder-only grant issuance.

## Boundaries

- Existing immutable agent profiles are not widened.
- Repository grants do not permit writes, command execution, network access or deployment.
- Each assignment still requires its own review/approval and selected repository roots.
- The native broker revalidates the project/root registration and version on every access.
- Grants expire after 90 days; revocation and renewal UI are not part of this milestone.

## Verification

Tests and typechecks are authored but have not been executed in this environment. No desktop build, runtime test pass or Rust build pass is claimed.
