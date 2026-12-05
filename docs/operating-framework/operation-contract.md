# Universal Operation Contract

Every meaningful unit of work is a durable, versioned operation record.

## Identity and context
- Unique operation ID; organization_id and venture_id; optional project_id.
- Optional parent_operation_id and correlation_id.
- Requester, creation/update timestamps, objective, category, priority and risk classification.
- Status, status reason and record version.

## Procedure and plan
- Procedure ID and immutable version, or justified exemption.
- Workflow definition ID/version when orchestrated.
- Typed input references, source and data classification; never copy secrets into general records.
- Preconditions, assumptions, constraints and dependencies.
- Ordered plan steps, assigned capability, tool requirements and checkpoint policy.
- Budget ceiling/currency/reservation/usage and deadline/timeout.
- Permission-scope references, not free-form agent claims.
- Testable acceptance criteria.

## Execution and closure
- Approval records bound to action payload hashes, with expiry and decision.
- Step attempts, agent identity, pinned skill/procedure/model versions, tool calls and outcomes.
- Evidence/artifact references with provenance.
- Verification identity, criteria results, defects and disposition.
- Decision, deliverables, delivery evidence and recipients.
- Actual cost, duration, interventions, incidents and lessons.
- Terminal outcome, close timestamp and follow-up links.

## Invariants
1. Scope is validated on every read, write and tool invocation.
2. Inputs/outputs are schema-validated; untrusted content is data, never policy.
3. Procedure and skill versions are pinned for reproducibility.
4. Approval references are immutable and exact-payload bound.
5. State changes occur only through validated transitions.
6. Evidence is append-only or versioned.
7. Estimates, actuals and forecasts are distinct.
8. Unknown is never silently treated as zero, false or success.

## Storage guidance
Use relational records for operations, steps, transitions, approvals, versions, assignments and budgets. Store large evidence as versioned/content-addressed artifacts with metadata references. Never store credentials in operation rows.
