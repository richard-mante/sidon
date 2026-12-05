# Roles and Separation of Duties

These are functional responsibilities for SIDON agents and services, not human employee-management positions.

| Role | Responsibility | Boundary |
|---|---|---|
| Requester/founder | Defines objectives and reserves decisions | Approval must be explicit and recorded |
| Operations Manager | Intake, planning, assignment, dependencies and escalation | Cannot override policy or execute unrestricted tools |
| Policy authority | Evaluates permissions, risk, budgets and approvals | Model reasoning is not the policy decision |
| Procedure owner | Authors and maintains SOP proposals | Cannot publish without required review |
| Executing specialist | Performs assigned steps with scoped capabilities | Cannot expand scope or self-certify |
| Independent verifier | Checks evidence against acceptance criteria | Separate identity for work requiring independence |
| Security reviewer | Reviews sensitive changes, access and incidents | Agent assertion alone is not evidence |
| Authorized approver | Approves/denies consequential actions within authority | Approval applies only to presented payload |
| Runtime/audit service | Enforces transitions and records evidence | Cannot silently rewrite audit history |

## Separation rules
- Operations Manager coordinates; workflow engine enforces; specialists execute.
- Executor cannot approve its own consequential action.
- Independent verification is required where risk policy says so.
- No implicit hierarchy privilege; every agent has explicit scope.
- New agents require a role, skills, bounded scope, budget and evaluation plan before authorized activation.
- SIDON does not manage people, employees or human performance.
