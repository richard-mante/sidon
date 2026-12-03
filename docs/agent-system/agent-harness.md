# Standard Agent Harness

Every SIDON agent executes inside a common, inspectable harness. Agent identity and behavior are versioned separately from individual runs.

## Agent definition

An agent definition declares:
- Stable identifier, name, functional capability domain, purpose and owner.
- Responsibilities, non-responsibilities and escalation conditions.
- Instruction version and output contract.
- Supported task types and required input schema.
- Allowed model profiles and routing constraints.
- Authorized tools and integration scopes.
- Data access boundaries and memory namespaces.
- Budget, time, concurrency and action limits.
- Required evaluation suite and acceptance criteria.

## Agent run lifecycle

1. Receive a task with objective, context, constraints and acceptance criteria.
2. Validate authorization, input schema, budget and dependencies.
3. Assemble minimal relevant context from approved sources.
4. Select a model profile through policy-aware routing.
5. Execute with scoped tools and bounded iteration.
6. Validate structured output and evidence references.
7. Persist artifacts, traces, tool events, cost and status.
8. Request approval where required; otherwise complete or escalate.
9. Capture outcome feedback for evaluation and learning proposals.

## Required output envelope

Every run returns a machine-readable envelope containing:
- status: completed, needs_input, blocked, failed or escalated.
- summary: concise result.
- artifacts: typed references to deliverables.
- evidence: source/observation references supporting material claims.
- assumptions: unresolved assumptions.
- risks: identified risks and severity.
- recommendations: proposed next actions.
- confidence: calibrated estimate with explanation, not a substitute for evidence.
- usage: model, tokens or equivalent units, elapsed time and estimated cost.

The exact schema will be formalized before implementation.

## Runtime controls

- Tool allowlists and least-privilege credentials.
- Per-run budgets, timeouts, concurrency caps and rate limits.
- Sandboxed execution for code and untrusted content.
- Explicit approval gates for external communications, purchases, financial actions, production writes and releases.
- Retry policies that distinguish transient failures from invalid outputs.
- Durable checkpoints for long-running work.
- Traceability of model choice, prompt version, context references, tool calls and outputs.

## Agent collaboration

Agents collaborate through tasks and artifacts, not hidden shared conversation state. Handoffs specify requested work, relevant context, expected output and acceptance criteria. The receiving agent can inspect the provenance of its inputs.

## Human boundary

Agents cannot assign tasks to, supervise, evaluate, compensate or make employment decisions about people. Human participation is limited to authorized approvals, research, professional judgment, physical tasks and other work requiring a person.
