# SIDON Agents Universe

**Status:** Registry experience increment; execution orchestration remains governed by the existing runtime and is not simulated by this UI.

## Purpose

The Agents Universe is the founder's environment for understanding the specialist AI actors SIDON can coordinate. It is not a people-management screen. Agents are software actors with explicit venture scope, role, versioned profile, capabilities, learning objectives and policy-bounded authority.

The founder should be able to answer:
- Which agents are registered in this venture?
- What is each agent's mission and role?
- What capabilities and permissions are referenced by its profile?
- What venture/project scope does the profile declare?
- What is its recorded lifecycle state?
- What is configured versus actually available at runtime?

## Current registry increment

The existing venture-scoped registry remains the source of truth. This UI increment adds:
- Search across agent name, role, ID, mission and responsibilities.
- Filters based on the actual template category and persisted lifecycle values.
- Stable alphabetical sorting for easier scanning.
- A profile inspector showing persisted identity, mission, responsibilities, capability-reference counts, declared venture/project scope, learning objectives, optional budget policy reference and record timestamps.
- Explicit distinction between a registered profile and an executing agent.

Template category is shown only when the profile's template reference resolves to a known library template. Manually created or unrecognized profiles are labelled Custom role. No department membership is inferred from arbitrary names or IDs.

## Assignment proposals and founder decisions

The runtime and desktop workspace support durable, venture-scoped assignment proposals linked to a classified operation and its published procedure/acceptance criteria. The founder can propose work from the Agents Universe, inspect persisted proposals and their audit history, and approve or reject a proposal with a reason. A proposal is bound to an exact agent profile version, objective, inputs, dependencies, acceptance criteria, allowlisted tool/permission references, optional budget-policy reference and execution limits.

- Proposal creation is founder-only, idempotent and scope-checked.
- Every dependency must already exist in the same venture/project scope.
- Requested tool and permission references must be subsets of the agent profile's references.
- Acceptance criteria must match criteria recorded on the linked operation.
- The founder can approve or reject the exact proposal using optimistic version checks.
- Proposal and decision events are append-only.
- The desktop workspace displays the real proposal status, limits, capability references and recorded decision events.

An approved assignment is **not** an executing agent. It does not acquire an execution lease, reserve budget, transition to ready/active, or create a run. Those transitions remain blocked until the corresponding capability, budget, lease, verification and worker runtime controls are implemented.

## Governance boundaries

- Creating a profile does not activate an agent, start a run, grant tools or permissions, create a budget, or authorize spending.
- A reference count is not proof that a capability is available, healthy or authorized at runtime.
- A lifecycle label is displayed exactly from the runtime's persisted value; the UI does not synthesize activity.
- Venture and project scope remains owned by the runtime. Portfolio-level summaries must not widen an agent's access.
- Agent runs, execution traces, artifacts, evidence, handoffs, pause/cancel controls and outcomes must be backed by their governed runtime records before they are presented as live. Assignment proposals and founder decisions are persisted; execution is not yet implemented.

## Next increments

1. Agent detail view with explicit version history and linked skills, procedures, knowledge collections, tools and permission grants.
2. Expand the assignment workspace with dependency selection, linked capability inspection and explicit budget reservation once the policy/budget runtime is connected.
3. Execution timeline sourced from append-only run events, with evidence and artifact navigation.
4. Human approval and bounded control surfaces for pause, resume or cancel where the runtime contract supports them.
5. Department/role-family views driven by explicit persisted taxonomy, not guessed from labels.
6. Agent-to-agent handoffs and cross-agent collaboration, scoped to the same venture unless an explicit policy allows otherwise.

## Design principles

- Keep SIDON Central as the conversational entry point; the Agents Universe is an exploration surface, not a competing home screen.
- Prioritize clarity and evidence over decorative activity indicators.
- Keep dense profile metadata inspectable without overwhelming the registry.
- Preserve keyboard access, responsive layouts and clear empty/loading/error states.
- Do not add fake agents, synthetic metrics, simulated execution logs or fabricated department membership.
