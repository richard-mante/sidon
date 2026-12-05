# Audit, Reporting and Performance

## Audit events
Record operation creation/classification, procedure/skill selection, policy decisions, approval request/decision/expiry, permission changes, tool invocation, external side effects, transitions, evidence/artifacts, verification, delivery, exceptions, incidents, budget reservation/consumption and learning promotion/rollback.

Each event includes event ID/time, actor identity/type, organization/venture scope, operation/step, action/outcome/reason, correlation ID and integrity metadata. Avoid secrets and unnecessary sensitive payloads; use protected references and hashes.

## Reporting
Distinguish planned/actual duration; estimated/actual cost and currency; criteria passed/failed/not run; rework and defects; retry/failure/partial rates; approvals/interventions/escalations; procedure adherence/deviations; tool/model availability and latency; measurable product outcomes.

## Performance principles
- Compare like-for-like work and account for complexity.
- Never optimize speed/cost by weakening safety or quality gates.
- Do not use one generic agent score.
- Attribute outcomes to agent, skill/procedure version, model, tool and context only where evidence supports it.
- Disclose sample size, uncertainty and missing data.
- Keep venture metrics isolated.

Performance signals create proposals, not automatic trusted changes. Every proposed update needs evidence, baseline, expected effect, evaluation, review, approval and rollback. Protected identity, permissions, audit and isolation changes require human review.
