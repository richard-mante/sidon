# SIDON AI Handoff and Continuity Contract

**Mandatory entry point for every new AI assistant, coding agent or human contributor.** The repository is canonical; never depend on previous chat history or hidden model memory.

## Read in this order

1. README.md and AI-START-HERE.md.
2. docs/product/organization-operating-model.md — canonical founder-confirmed product north star.
3. docs/continuity/current-state.md — live implementation state, merged PRs, gaps and verification evidence.
4. docs/continuity/README.md — continuity protocol.
5. docs/decisions/README.md and relevant ADRs.
6. planning/implementation/PROJECT-BLUEPRINT.md and ROADMAP.md.
7. Relevant organization/venture, agent workforce/harness, operating framework, knowledge, operations, runtime, model hub and governance specifications.
8. Latest dated session log.
9. Actual source, migrations, tests, open/merged PRs, commits and CI runs relevant to the task.

## SIDON in one paragraph

SIDON is a private AI-operated organization workspace for a founder/CEO operating multiple independent software ventures. The founder primarily talks to SIDON through one conversational executive interface. SIDON coordinates specialized agents across departments, turns objectives and discovered opportunities into evidence-backed feasibility assessments, use cases, plans, assignments and verified outcomes, and exposes the living organization through interactive venture, department, agent, operation and knowledge workspaces. **The chat is the front door; the organization is the product.**

## Non-negotiable truths

- Founder is CEO; SIDON is executive intelligence and coordination.
- Workforce is AI agents/software systems, not human employees.
- Multiple ventures are first-class and isolated by default.
- Software-first: opportunity discovery, research, product, engineering, quality, marketing, finance and operations.
- Founder ideas and approved autonomous discovery use the same evidence-backed lifecycle.
- Feasibility precedes consequential investment/execution.
- Personas, problem statements, use cases, acceptance criteria and validation evidence are core artifacts.
- Repository onboarding grants bounded folder/repository scope and produces source-grounded project understanding, architecture map, use cases, backlog and delegated work plan.
- Tools such as Graphify are optional. Discovery, license/security review, installation and execution are explicit, policy-controlled and auditable.
- Primary interface is conversational/immersive with a living organization view, not disconnected dashboards or dummy agent cards.
- Agent/department/graph/operation screens are interactive views into canonical records and real runtime behavior.
- Knowledge Universe explains what SIDON knows and why; Operations Universe explains what it is doing and what happened. They connect.
- A model response, agent profile, operation record or animation is not proof of execution.
- Runtime policy authorizes tools and side effects. Prompts/UI never grant permissions.
- Preserve venture isolation, explicit cloud consent, free/open model preference, controlled autonomy, approvals, audit, budgets and emergency stop.
- Never claim tests, builds, scans, research, installations or execution succeeded without evidence.

## Accepted JARVIS and computer-operation experience

Read [docs/product/jarvis-experience.md](../product/jarvis-experience.md) before changing presence, voice, navigation, computer-use, system-awareness or command execution. SIDON must be a full JARVIS-style operating environment: one living presence, shared voice/text conversation, typed command execution, native navigation, bounded project/file access, separately permissioned external desktop control and read-only Linux telemetry. Push-to-talk first; no wake word/always-on capture by default. Commands must pass the same trusted runtime policy as text/agent actions. No unrestricted shell, generic click executor, covert private-content access or fabricated state. Distinguish target capability from implemented/verified behavior.

## How to continue

1. Refresh GitHub main, branches, open/merged PRs and CI.
2. Inspect source, migrations, contracts, tests and docs; do not infer implementation from UI or roadmap.
3. Read the accepted JARVIS experience specification when relevant.
4. Map work to canonical records, owners, scopes, lifecycle, events and trust boundaries.
5. Connect/refactor existing foundations; avoid duplicate models and large-bang rewrites.
6. Implement vertical slices: contracts → domain rules → persistence → runtime → UI → tests → docs.
7. Never create decorative activity or claim a capability is live before its runtime path exists.
8. Use focused branches/PRs; inspect the complete diff and CI/check evidence.
9. **Standing founder instruction: implementation PRs target and merge into `development`, never `main` by default.** Use feature branches from `development`. After review and required checks pass, merge completed implementation PRs into `development`; resolve conflicts rather than asking the founder to merge. If checks cannot execute, keep the PR open and report the blocker—do not treat missing CI as a pass or merge unverified execution/security changes.
10. **Never merge into `main` without the founder's explicit release approval.** A `main` merge is a deliberate release boundary, not the default integration path.
11. Verify the merge commit and update continuity docs. A merge is not a green build.
12. Keep important decisions and state in the repository, never only in chat.

## Status vocabulary

- **Accepted:** founder-confirmed direction.
- **Proposed:** candidate design awaiting decision/evidence.
- **Implemented:** source exists; not necessarily verified.
- **Merged:** on main; not necessarily tested.
- **Verified:** named checks actually ran and passed in the stated environment.
- **Blocked:** concrete dependency/defect prevents progress.
- **Not implemented:** no complete implementation.
- **Not connected:** parts exist but end-to-end runtime path is missing.

Always state exact PR, commit, test and verification evidence when available.
