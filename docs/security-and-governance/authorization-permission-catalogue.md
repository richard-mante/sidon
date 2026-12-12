# SIDON Authorization Permission Catalogue

**Status:** Proposed permission taxonomy and authorization contract — not implemented or approved  
**Scope:** typed permissions, role presets, resource scopes, risk overlays and decision semantics  
**Related:** [Workspace authorization architecture](workspace-authorization.md), [Policy engine](policy-engine.md), [Governed execution broker](execution-broker-architecture.md), [SEC-03](../diagrams/drawio/SEC-03-workspace-authorization-model.drawio)

> This is a starting catalogue for product and security review. It is intentionally not a complete list of every future capability. A permission appearing here does not imply that its route or enforcement currently exists.

## 1. Design rules

1. **Permissions describe actions on resources.** A role is only a reusable bundle of permission grants.
2. **No wildcard authority.** Avoid `*`, `admin=true`, or client-controlled role claims. New permissions are not automatically granted to existing roles.
3. **Deny by default.** Missing, stale, malformed or ambiguous grants deny protected access.
4. **Workspace membership is necessary but insufficient.** A member still needs permission for the resource and action.
5. **Scope only narrows authority.** Project/team/location grants cannot exceed the workspace boundary or the grantor's own authority.
6. **Risk is a separate overlay.** A role permission does not bypass action risk classification, policy, approval, budget, step-up or emergency stop.
7. **Delegation is bounded.** A delegate cannot receive more authority than the delegator can lawfully grant; delegation cannot silently create owner or platform privileges.
8. **Authorization is re-evaluated at execution.** Queued work and prior approvals are not permanent bearer capabilities.
9. **Read and discover are separate.** Search/list access must not leak resource existence, counts, snippets or metadata beyond visibility rules.
10. **Every decision is explainable and auditable.** Record principal, actor, workspace, resource, action, policy version, matched grants/denials and reason code without logging secrets or unnecessary content.

## 2. Permission naming and shape

Use a stable namespace:

`<domain>.<resource>.<action>`

Examples:
- `workspace.settings.read`
- `workspace.members.invite`
- `project.task.create`
- `customer.record.update`
- `drive.file.share`
- `invoice.document.issue`
- `integration.connection.invoke`

A permission definition should include:
- stable permission key and version;
- resource type and supported actions;
- risk classification / required policy overlay;
- whether it is assignable to custom roles;
- whether it is delegable to service principals;
- supported scope types (workspace, project, team, location, individual resource);
- whether step-up, dual control or a specific approval is always required;
- audit and retention classification.

Do not put resource IDs or workspace IDs inside the permission string. Those belong in the authorization request and grant scope.

## 3. Proposed domain permission catalogue

The following actions are candidate keys. They must be reconciled with the eventual API/resource model before implementation.

| Domain | Candidate permissions | Notes |
|---|---|---|
| Workspace | `workspace.read`, `workspace.settings.read`, `workspace.settings.update`, `workspace.export.request`, `workspace.close.request` | Closing, transfer and destructive lifecycle actions need stronger controls than ordinary settings. |
| Membership | `workspace.members.read`, `workspace.members.invite`, `workspace.members.update`, `workspace.members.suspend`, `workspace.members.revoke`, `workspace.roles.assign` | Role assignment must be constrained by grantor authority; no self-escalation. |
| Organisation/business | `organisation.record.read`, `organisation.record.update`, `business.profile.read`, `business.profile.update` | These are workspace-owned records, not tenant boundaries themselves. |
| Team/location | `team.read`, `team.create`, `team.update`, `team.member.assign`, `location.read`, `location.update` | Scope-bound grants may apply to one team or location only. |
| Projects/work | `project.read`, `project.create`, `project.update`, `project.archive`, `task.read`, `task.create`, `task.assign`, `task.update`, `task.cancel` | Assignment does not automatically grant unrelated project access. |
| Workforce | `worker.read`, `worker.install`, `worker.configure`, `worker.disable`, `worker.delegate`, `worker.run.inspect` | Worker configuration and execution are distinct permissions. |
| Conversations | `conversation.read`, `conversation.create`, `conversation.participant.manage`, `conversation.export` | Access to an agent conversation does not itself authorize tool execution. |
| Knowledge | `knowledge.read`, `knowledge.create`, `knowledge.update`, `knowledge.publish`, `knowledge.delete.request` | Retrieval must apply source and derived-record visibility rules. |
| Drive/files | `drive.file.read`, `drive.file.upload`, `drive.file.update`, `drive.file.download`, `drive.file.share`, `drive.file.delete.request` | Object storage keys are never authorization tokens. |
| Customers/CRM | `customer.record.read`, `customer.record.create`, `customer.record.update`, `customer.record.export`, `customer.contact.restrict` | Contact data has privacy classification and consent requirements. |
| Sales/commercial | `deal.read`, `deal.create`, `deal.update`, `quote.prepare`, `quote.send`, `job.schedule`, `job.assign`, `job.complete` | Sending or committing an offer is a consequential side effect and uses the broker. |
| Finance | `invoice.read`, `invoice.prepare`, `invoice.issue`, `payment.status.read`, `refund.request`, `refund.execute`, `payout.destination.update` | Payment confirmation must come from verified provider evidence. Refunds and payout destination changes require strong controls. |
| Integrations | `integration.catalog.read`, `integration.connection.create`, `integration.connection.read`, `integration.connection.update`, `integration.connection.revoke`, `integration.connection.invoke` | Provider scopes are an additional constraint, not a substitute for SIDON authorization. |
| Governance | `policy.read`, `policy.update`, `approval.request`, `approval.decide`, `budget.read`, `budget.update`, `audit.read`, `autonomy.configure`, `emergency_stop.activate`, `emergency_stop.release` | Some actions are owner-only or require independent approval; custom roles cannot override platform invariants. |
| Sharing | `share.create`, `share.read`, `share.revoke`, `share.accept` | Grantor must hold share authority and the permissions being shared. |
| Notifications | `notification.read`, `notification.preference.update`, `notification.send` | Sending outbound messages is also subject to consent, channel policy and the execution broker. |

A future product-specific domain may add permissions, but it must not bypass the common authorization contract.

## 4. Built-in role presets (illustrative)

Role presets are starting bundles, not hard-coded authorization branches. The final catalogue must be tested against real user journeys and least-privilege expectations.

| Capability area | Owner | Administrator | Manager | Member | Guest |
|---|---|---|---|---|---|
| Workspace read / ordinary work | Yes | Yes | Yes | Yes | Explicit share only |
| Workspace ownership transfer / close | Owner-only | No | No | No | No |
| Workspace settings | Full, subject to platform invariants | Operational settings | No by default | No | No |
| Invite members | Yes | Yes, bounded | Optional delegated scope | No | No |
| Assign roles | Yes | Limited to roles they can grant | No by default | No | No |
| Manage team/project scope | Yes | Yes | Assigned scope | Assigned scope | Explicit share only |
| Configure AI workers | Yes | Yes, within policy | Assigned scope if delegated | Use approved workers | No by default |
| View audit | Yes | Defined workspace audit scope | Own operational scope | Own activity | No |
| Change policy/autonomy | Yes | Narrow delegated policy settings | No by default | No | No |
| Approve consequential action | Not implied by role; explicit approver grant and separation-of-duties checks | Same | Same | Same | No |
| Finance and payout controls | Owner/explicit finance grant | Optional explicit grant | No by default | No | No |
| Platform support access | Never inherited | Never inherited | Never inherited | Never inherited | Never inherited |

**Important:** an Owner role does not bypass authentication assurance, fraud controls, provider verification, immutable audit, hard platform limits or any legally required separation of duties. For a one-person personal workspace, the account owner may be the only human approver, but the service must still bind approvals to the exact action payload and record the actor.

## 5. Risk overlays and high-impact actions

Permission answers “may this principal attempt this kind of action on this resource?”. Risk policy answers “under what conditions may this particular action proceed?”.

| Action class | Examples | Required overlay (proposed baseline) |
|---|---|---|
| Read | View an authorized task or project | Membership/resource permission; data classification and audit policy |
| Reversible workspace edit | Update a project description or internal note | Permission; optimistic concurrency; audit |
| External communication | Send email/message, publish content, contact prospect | Permission + consent/channel rules + exact recipient/content preview + policy; approval according to autonomy/risk |
| Commercial commitment | Send binding quote, accept terms, issue invoice | Permission + exact payload + budget/financial policy + approval where configured |
| Financial movement | Refund, payout, transfer, change payout destination | Strong authentication, explicit action approval, separation of duties where possible, provider verification, idempotency and audit |
| Security administration | Grant/revoke access, change roles, rotate integration credentials | Permission + step-up; prohibit self-escalation; invalidate affected sessions/capabilities |
| Destructive action | Delete/export sensitive data, close workspace | Permission + explicit confirmation; delay/recovery or second approver where configured |
| Platform operation | Cross-tenant support, abuse action, emergency intervention | Separate platform operator grant, purpose-bound JIT access, independent audit/review |

This table is not a final risk taxonomy. It establishes that roles cannot flatten risk controls.

## 6. Decision algorithm

A reference authorization decision should be evaluated in a stable order:

1. Validate request shape and authenticated credential.
2. Resolve an active principal and actor type from trusted server-side state.
3. Resolve explicit workspace selector; reject missing/ambiguous context.
4. Verify workspace lifecycle and active membership or valid service-principal installation.
5. Resolve the target resource from storage and read its authoritative owner workspace.
6. If resource owner differs, require an active share grant with the requested action and recipient scope.
7. Evaluate role bindings and direct grants at their explicit scopes; calculate only the intersection of applicable authority.
8. Apply explicit deny precedence and hard invariants.
9. Apply delegation limits and verify the delegator still holds the authority.
10. Apply policy risk, approval, budget, step-up and emergency-stop checks.
11. Return a decision with stable reason code, policy version and expiry/revalidation requirement.
12. For side effects, persist a durable invocation and re-evaluate current authority immediately before dispatch through the governed execution broker.

Pseudocode (illustrative, not an implementation contract):

```text
authorize(principal, workspaceSelector, action, resource):
  principal = authenticate_and_load(principal)
  require principal.active

  workspace = resolve_workspace(workspaceSelector)
  require workspace.active

  owner = load_authoritative_owner(resource)
  if owner.workspace_id != workspace.id:
    share = resolve_active_share(owner.workspace_id, workspace.id, resource)
    require share.allows(action)

  membership = resolve_active_membership_or_service_grant(principal, workspace)
  require membership.active

  grants = resolve_scoped_grants(principal, workspace, action, resource)
  require grants.has_allow
  require not grants.has_explicit_deny
  require delegation_is_current_and_narrow_enough(principal, action, resource)

  return policy_overlay(principal, workspace, action, resource)
```

The pseudocode is intentionally incomplete about database transactions, policy evaluation and race handling. The implementation must use consistent snapshots or equivalent concurrency controls and must not rely on a stale authorization cache for consequential actions.

## 7. Reason codes and user-facing outcomes

Return stable internal reason codes; translate them into safe user-facing messages at the API boundary.

| Reason code | Meaning | Safe user-facing outcome |
|---|---|---|
| `AUTH_REQUIRED` | No valid authenticated principal | Sign in again |
| `PRINCIPAL_SUSPENDED` | Account or service principal inactive | Access unavailable; contact an administrator |
| `WORKSPACE_CONTEXT_REQUIRED` | No explicit workspace selected | Select a workspace |
| `WORKSPACE_UNAVAILABLE` | Workspace missing, inactive or inaccessible | Workspace unavailable |
| `MEMBERSHIP_REQUIRED` | No active membership/service grant | Ask a workspace owner to grant access |
| `RESOURCE_NOT_AVAILABLE` | Resource absent or not visible | Resource unavailable |
| `PERMISSION_DENIED` | No matching allow or explicit deny | You do not have permission for this action |
| `SHARE_REQUIRED` | Cross-workspace grant absent/expired | Request access from the source workspace |
| `DELEGATION_EXPIRED` | Worker/integration authority expired or revoked | Re-authorize the assigned capability |
| `STEP_UP_REQUIRED` | Stronger authentication required | Confirm identity before continuing |
| `APPROVAL_REQUIRED` | Action needs an authorized human decision | Review and approve the exact action |
| `BUDGET_EXCEEDED` | Budget limit unavailable or exceeded | Adjust the approved budget or request review |
| `EMERGENCY_STOP_ACTIVE` | Workspace or scope stopped | Execution is paused by a safety control |
| `POLICY_STALE` | Policy changed after authorization | Re-evaluate the action |

Avoid distinguishing “resource does not exist” from “resource exists in another tenant” where that distinction leaks data.

## 8. API contract guidance

Potential endpoint shapes, subject to API design review:

| Operation | Suggested shape | Authorization requirement |
|---|---|---|
| List accessible workspaces | `GET /me/workspaces` | Account-level; return only active accessible workspace summaries |
| Get workspace | `GET /workspaces/{workspaceId}` | `workspace.read` |
| Invite member | `POST /workspaces/{workspaceId}/members/invitations` | `workspace.members.invite`; grantor cannot grant beyond own authority |
| Accept invitation | `POST /invitations/{token}/accept` | Token proof + intended account verification; single-use and expiring |
| Change role | `PUT /workspaces/{workspaceId}/members/{membershipId}/roles` | `workspace.roles.assign`; no self-escalation |
| Remove/suspend member | `POST /workspaces/{workspaceId}/members/{membershipId}/revoke` | Specific membership management permission; audit and invalidate grants |
| Create share | `POST /workspaces/{workspaceId}/shares` | `share.create` on source resource; explicit recipient/actions/expiry |
| Revoke share | `POST /workspaces/{workspaceId}/shares/{shareId}/revoke` | `share.revoke`; propagate invalidation |
| Inspect access decision | Internal/admin-only decision trace | Audit permission; redact sensitive policy internals from ordinary members |
| Execute action | Broker invocation API, not direct provider route | Resource permission + policy + approval + budget + final live re-check |

These are illustrative REST shapes. Do not implement them until API versioning, invitation delivery, account recovery, idempotency and event contracts are designed.

## 9. Acceptance tests

At minimum, test:
- user is a workspace member but lacks permission for a resource;
- user has a project grant but attempts a sibling project;
- manager attempts to assign a role more powerful than their own;
- custom role attempts to grant a reserved permission;
- explicit deny overrides inherited allow;
- membership is revoked after a job is queued but before dispatch;
- delegator loses permission while worker assignment remains active;
- worker attempts self-approval or membership administration;
- integration token remains valid after user disconnects it (must fail);
- share expires or is revoked while a derived search index still contains content;
- workspace ID is changed in the request while resource ID remains constant;
- cache or pooled DB connection reuses a prior tenant's authorization context;
- approval payload digest or policy version changes before execution;
- platform support operator attempts access without an active purpose-bound grant.

Every negative test must assert both that the operation is denied and that no sensitive content, side effect, notification or cross-tenant metadata leaks.

## 10. Open decisions

- Final permission granularity: domain-level versus resource/action-level for each product area.
- Whether custom roles are available at launch or only built-in roles.
- Exact owner/admin/manager/member/guest preset bundles.
- Which high-risk actions require dual control rather than one explicit approver.
- Whether project/team/location visibility is attribute-based, explicit ACL, or a constrained combination.
- How external communications consent and financial rules map into shared risk policy.
- Which API style and route shapes are adopted.
- How permission definitions are versioned and migrated without silently widening existing grants.

## 11. Implementation boundary

No application code, database schema, API route, permission grant or test was changed by this document. It is a proposed catalogue to be reviewed alongside the workspace authorization architecture. Implementation should begin only after the workspace/identity migration plan, permission catalogue and execution broker contracts are approved together.
