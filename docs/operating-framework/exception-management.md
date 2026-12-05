# Exception and Recovery Management

Exceptions are first-class operation outcomes, not hidden model reasoning.

## Categories
Missing/contradictory inputs; invalid procedure or dependency; insufficient permission/approval/budget; model/provider unavailability; agent/tool failure; malformed output or repeated QA failure; changed external state; duplicate or uncertain side effect; partial completion; failed compensation; security/privacy/data-integrity incident.

## Exception record
Operation/step, category/severity, detection time and actor, evidence, affected scope, whether side effects occurred, containment, retryability, owner, resolution decision, approval and outcome.

## Resolution choices
Clarify, wait, retry, reconcile, reassign, correct, compensate, rollback, suspend, cancel or escalate. The selected response must be supported by procedure and policy.

Retries are bounded and only allowed when idempotency/reconciliation makes them safe. Never blindly retry an uncertain payment, deployment or external mutation.

## Recovery
Preserve last known-good checkpoint and committed side-effect ledger. Determine whether to resume, reconcile external state or create a linked operation. Compensation is only used when defined and authorized; it does not erase the original event. Preserve partial results. Revalidate prerequisites, approvals and budgets before resuming.

## Incident path
Contain first: pause affected workflows, revoke relevant capabilities, preserve evidence and notify the authorized owner. Do not allow an agent to conceal or self-close a material incident.
