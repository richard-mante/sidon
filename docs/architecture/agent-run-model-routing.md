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
