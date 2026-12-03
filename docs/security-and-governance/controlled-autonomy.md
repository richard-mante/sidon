# Controlled Autonomy and Approval Policy

**Status:** Initial policy baseline. Exact thresholds and approver roles remain to be configured.

## Principle
SIDON agents may independently perform bounded work within an assigned task, venture scope, tool allowlist, time limit, and budget. The model itself never decides whether it has permission to perform an action.

## Action classes

| Class | Examples | Default handling |
|---|---|---|
| A — Internal and reversible | Research, summarize, draft, classify, analyze local authorized data | Allowed within task scope and budget |
| B — Internal changes | Create internal artifacts, update task status, edit a branch/workspace, run approved tests | Allowed only through scoped tools; log action |
| C — External but non-committing | Fetch public data, create a draft campaign, prepare an email, open a pull request | Allowed only when integration scope permits; may require review by venture policy |
| D — External consequential | Send messages, publish content, launch campaigns, create paid services, purchase, spend, change production data, deploy | Explicit human approval required |
| E — Security and governance | Change permissions, reveal credentials, modify policy, disable audit, promote production models/skills | Restricted to authorized human administrators and controlled release workflows; never agent self-approval |

## Approval contract
An approval request is bound to:
- Requesting agent and run.
- Venture and project scope.
- Exact action type and target.
- Exact proposed payload or payload hash.
- Expected side effects and cost.
- Expiry time and policy version.

If the payload changes, the approval is invalid and must be requested again. Approval cannot be reused for a different action.

## Budget controls
Budgets should exist at organization, venture, workflow, agent-run, and model-call levels. Enforcement occurs before the action or model call. Limits include spend, tokens or equivalent usage, runtime, concurrency, and external request volume.

Initial numeric limits are intentionally not hardcoded in this policy; they must be configurable and approved by the owner.

## Emergency controls
- Pause a venture.
- Pause a workflow or agent run.
- Revoke an integration.
- Disable remote model processing.
- Stop all agent execution.
- Revoke a model or skill version.

Emergency controls must be available even when the model runtime is unhealthy.

## Audit requirements
Record policy version, decision, actor, target, venture, approval identity, timestamp, outcome, and relevant task/run references. Do not log raw secrets or unnecessary personal data.

## Implementation rule
All tool calls that can create side effects pass through the policy enforcement and tool broker. Hiding a button in the UI is not enforcement.
