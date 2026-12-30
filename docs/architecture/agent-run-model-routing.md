# Agent run model routing

Agent model assignments are mutable routing decisions, while queued runs are durable execution records. A run therefore snapshots its model routing at creation time.

## Queue-time resolution

The `agents.runs.create` command accepts a model task type. The native command defaults omitted task types to `planning` for compatibility; callers can provide an explicit task type such as `agentic_coding`.

When the runtime queues a run, it resolves the latest assignment for the exact organization, venture, agent and task type. If a matching assignment exists, the run stores the model profile ID and immutable profile version alongside its task type. If no assignment exists, the run records its task type without a model profile. A future model-backed executor must fail closed for that run rather than silently choosing a different model.

## Immutable execution choice

Changing an agent's model assignment appends a new routing record. It does not alter existing run records. A queued or resumed run therefore resolves the exact profile version recorded on the run, not the latest profile assignment.

Run idempotency is based on the original run request. Replaying the same idempotency key returns the original pinned model choice even if the agent's current routing has since changed. Reusing the key for a different task type is rejected.

## Migration and compatibility

Migration 26 adds the task type and optional model-profile snapshot columns to the `agent_runs` table after its original creation migration. It applies to both upgraded and newly bootstrapped databases. Existing runs receive the `planning` task type and retain no model-profile snapshot.

This change connects durable model routing to the worker execution context. It does not yet implement the Ollama agent executor, prompt construction, tool-call parsing, model capability probing, or automatic worker startup.


## Local planning executor

The runtime now starts one trusted local planning worker as part of its own lifecycle. It polls the durable queue, but only claims runs whose task type is `planning` and whose model profile ID and immutable version were pinned when the run was created. Runs without a pinned profile and task types outside the executor's current capability remain queued; the worker does not guess a model or consume those runs.

The planning executor resolves the exact profile version from the run record and calls the existing local Ollama provider. It supports bounded JSON output, a bounded generation timeout, and cancellation through the worker's abort signal. It supplies the assignment objective, operation objective, bounded acceptance criteria and declared input references to the model.

The initial executor milestone was planning-only, with no tool access or evidence claims. The current repository-capable extension retains that fallback for assignments without project scope, an explicitly assigned root reference, or both layers of tool permission. In that fallback, output must match a strict schema and evidence references must be empty. The independent verification stage still decides whether the proposed result satisfies the operation's acceptance criteria.

Coding and agentic-coding runs remain queued for a future executor that supports those task types and their additional capabilities.


## Governed read-only repository research

The runtime planning worker can now use the native repository broker for read-only research when the approved assignment explicitly includes repository root references in `inputRefs`. The reference format is `repository-root:<root-uuid>@<root-version>`. A reference is only a requested scope: the native broker still resolves the exact root and version, checks revocation and filesystem identity, and rejects stale or unregistered roots.

The executor exposes `repository.inventory` and `repository.read` only when both the assignment's `allowedToolRefs` and the active agent profile's `toolRefs` contain the tool. It constructs the policy request from trusted run, operation, agent and assignment context; model output cannot choose organization, venture, project, actor, risk, action class, environment, cost or policy version. The existing runtime broker then revalidates the lease, assignment, active grants, emergency stop, budget reservation and exact payload before dispatch.

Repository inventory is capped at depth 4 and 200 entries per call. File reads are capped at 8 KiB per call. The executor allows at most 20 successful tool calls, rejects repeated identical requests, and submits evidence references only for successful durable tool receipts. Repository text is transient model context; it is not copied into durable receipts. File contents remain subject to native inspection exclusions and redaction.

The executor remains read-only. It cannot edit files, run shell commands, install dependencies, access remote services or deploy code. Tool denial, approval-required outcomes, failed calls and uncertain receipts stop the run; there is no automatic retry. Assignments without project scope, assigned root references or both layers of tool permission fall back to planning without repository access.


## Project-scoped setup and founder grants

The desktop setup flow now supports project-scoped operations and agent profiles. An agent profile must explicitly include a project in its immutable `scope.projectIds`; an assignment must use the same project scope as its linked operation. The assignment UI lists only registered active repository folders for that operation's project and adds the selected root IDs and versions to `inputRefs`.

Repository capability is an explicit founder-only choice when creating an agent profile. Enabling it issues one project-scoped permission grant per selected project, limited to `repository.inventory` and `repository.read`, local execution, low risk, and a 90-day expiry. The profile stores those grant references and the two read-only tool references. Non-founder administrators cannot issue these grants. Assignment approval remains a separate workflow, and the native broker continues to enforce the active grant and exact project/root scope on every invocation.

Existing immutable agent profiles are not silently widened. The current desktop creation flow creates a new agent identity/profile; it does not yet provide a profile-version upgrade flow for an existing agent. Existing profiles must not be mutated to add project scope or repository capability.
