# Session log: project-scoped agent repository setup UI

Date: 2026-12-15

## Baseline

Continued from PR #188, which provides the local repository research executor and requires an explicitly assigned project/root reference.

## Implemented

- Agent creation supports explicit project scope selection.
- The founder can opt into read-only repository research when creating an agent with one or more project scopes.
- The runtime creates a separate 90-day permission grant for each selected project. Each grant allows only local, low-risk `repository.inventory` and `repository.read` actions.
- Non-founder administrators cannot issue these grants, even if they can manage agents and read projects.
- Operations can be created with a project scope.
- Agent assignments inherit the selected operation's project scope and cannot choose a different project.
- Assignment UI lists registered active repository folders for that project and attaches selected root IDs and versions as assignment input references.
- Agent profile tool refs and permission grant refs are prefilled into the assignment form, where assignment-level selection remains independently reviewable.
- Project-read permission is required for project-scoped agent creation, operation creation and assignment creation.
- Added tests for scoped grant persistence, missing project scope, cross-venture project rejection and founder-only grant issuance.

## Current limitations

- Existing immutable agent profiles are not widened; the desktop flow creates new agent profiles only.
- Grant revocation and renewal UI are not implemented; generated grants expire after 90 days.
- The repository executor remains read-only and planning-task-only.
- Tests and builds have not been executed in this environment.
