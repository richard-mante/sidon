# Agent run model routing

Agent model assignments are mutable routing decisions, while queued runs are durable execution records. A run therefore snapshots its model routing at creation time.

## Queue-time resolution

The `agents.runs.create` command accepts a model task type. The native command defaults omitted task types to `planning` for compatibility; callers can provide an explicit task type such as `agentic_coding`.

When the runtime queues a run, it resolves the latest assignment for the exact organization, venture, agent and task type. If a matching assignment exists, the run stores the model profile ID and immutable profile version alongside its task type. If no assignment exists, the run records its task type without a model profile. A future model-backed executor must fail closed for that run rather than silently choosing a different model.

## Immutable execution choice

Changing an agent's model assignment appends a new routing record. It does not alter existing run records. A queued or resumed run therefore resolves the exact profile version recorded on the run, not the latest profile assignment.

Run idempotency is based on the original run request. Replaying the same idempotency key returns the original pinned model choice even if the agent's current routing has since changed. Reusing the key for a different task type is rejected.

## Migration and compatibility

Migration 26 adds the task type and optional model-profile snapshot columns to existing `agent_runs` tables. Existing runs are assigned the `planning` task type and retain no model-profile snapshot. New databases create the columns with the run table and the migration safely detects that they already exist.

This change connects durable model routing to the worker execution context. It does not yet implement the Ollama agent executor, prompt construction, tool-call parsing, model capability probing, or automatic worker startup.


## Local planning executor

The runtime now starts one trusted local planning worker as part of its own lifecycle. It polls the durable queue, but only claims runs whose task type is `planning` and whose model profile ID and immutable version were pinned when the run was created. Runs without a pinned profile and task types outside the executor's current capability remain queued; the worker does not guess a model or consume those runs.

The planning executor resolves the exact profile version from the run record and calls the existing local Ollama provider. It supports bounded JSON output, a bounded generation timeout, and cancellation through the worker's abort signal. It supplies the assignment objective, operation objective, bounded acceptance criteria and declared input references to the model.

This first executor is intentionally planning-only. It does not expose repository tools, read files, perform external side effects, or claim that the assignment has been completed. Its output must match a strict schema and evidence references must be empty. The independent verification stage still decides whether the proposed result satisfies the operation's acceptance criteria.

The native repository broker and governed tool invocation path remain separate. Repository tool execution is not enabled until the executor can receive verified root identifiers and versions and construct policy requests from trusted runtime state. Coding and agentic-coding runs remain queued for a future executor that supports those capabilities.
