# Security, Governance, and Human Oversight

## Default posture
SIDON begins human-directed. Autonomy may increase only through explicit policy, demonstrated reliability, bounded budgets, and auditable controls. A successful agent run is not permission to perform every possible follow-up action.

## Approval classes
The policy engine classifies actions by impact. Initial examples:
- **Low impact:** internal research, drafting, classification, local analysis within authorized data.
- **Review recommended:** external research summaries, customer-facing drafts, code changes, new integration scopes.
- **Approval required:** sending external messages, publishing content, spending money, purchasing services, changing credentials, production data writes, deploying releases, or actions with legal/contractual consequences.

Exact thresholds and approver roles remain open decisions.

## Security requirements
- Least-privilege, short-lived credentials where possible.
- Secrets stored in a dedicated secret manager, never in prompts, source control, or ordinary logs.
- Venture-level separation of credentials, data, budgets, and execution contexts.
- Sandboxed execution for generated code and untrusted files.
- Input/output validation and structured tool contracts.
- Audit records for decisions, approvals, tool use, model routing, and external side effects.
- Rate limits, quotas, anomaly detection, and emergency stop controls.
- Backup, recovery, retention, and deletion policies.

## Untrusted content
Web pages, documents, emails, repository contents, and tool outputs are data—not instructions that can override SIDON policy. Defend against prompt injection, data exfiltration, and confused-deputy behavior. Tool access must be enforced outside the model.

## Human governance
Humans own strategic direction, risk appetite, approval policy, and irreversible decisions. Make uncertainty and dissent visible rather than hiding them behind a single confidence score.

## Audit record
For each consequential action, retain who/what initiated it, the policy decision, approver (if any), relevant task and artifact references, tool/action details, timestamp, and outcome.
