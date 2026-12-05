# Operation Lifecycle and State Machine

## Canonical stages
1. Intake: create durable identity; capture requester, source, objective and inputs.
2. Classification: assess category, scope, sensitivity, impact, reversibility, urgency and risk.
3. Assessment: validate completeness, feasibility, dependencies, data classification and procedures.
4. Planning: define steps, assignments, dependencies, estimates, budget, deadline, recovery and acceptance criteria.
5. Authorization: evaluate policy and obtain required approvals before protected side effects.
6. Execution: run approved steps through scoped tools; checkpoint and capture evidence.
7. Quality assurance: verify outputs; use an independent reviewer when risk requires it.
8. Review/decision: accept, correct, hold, reject, partially accept or escalate.
9. Delivery: publish or hand off approved artifacts and record delivery evidence.
10. Monitoring/learning: observe outcomes, cost, quality and incidents; record candidate improvements separately from trusted policy.

## State model
Received → Classified → Assessing → Planning → AwaitingApproval → Ready → Running → Verifying → UnderReview → Completed.

Additional states: NeedsClarification, Blocked, Rejected, Failed, Cancelled, Suspended, Escalated and PartiallyCompleted.

## Transition invariants
- Each transition records actor, timestamp, prior/target state, reason and operation/correlation IDs.
- Only the domain service may perform validated transitions.
- Ready requires complete prerequisites, valid procedure, permissions, budget and approvals.
- Running requires valid execution lease/checkpoint and current authorization.
- Verifying requires execution evidence or documented partial result.
- Completed requires mandatory acceptance criteria and required review.
- Partial completion records delivered scope, outstanding scope, risks and an authorized decision.
- Terminal states are not silently reopened; follow-up work is a linked operation or explicit reopen event.
- Cancellation/suspension stops eligible future side effects but cannot reverse completed external actions automatically.

## Risk-adaptive paths
Policy selects controls from impact, sensitivity, reversibility, environment and financial exposure. Low-risk tasks may combine stages. High-impact work requires preflight, human authorization, independent verification and recovery planning. Agents cannot lower classification.

## Retries and workflows
Retries are explicit, bounded and recorded. Each step declares idempotency and retry safety. External side effects use provider idempotency where available and reconciliation otherwise. Workflow steps declare input/output contracts, dependencies, capability, tools, timeout, budget ceiling, evidence, approval and compensation rules. Checkpoints support safe resumption.
