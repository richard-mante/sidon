# Procedure Registry and Governance

An SOP is an enforceable, versioned operating asset, not merely a prompt.

## Procedure specification
Stable ID/title/domain; owner role; status/version; author/reviewers/approval/effective date; trigger, purpose, scope and exclusions; applicable risk; required inputs/preconditions/dependencies; ordered steps and responsible capability; allowed tools and permission references; outputs and quality gates; evidence/retention; exceptions, stop conditions, escalation and recovery; approval/independent-review rules; evaluation cases and known limitations.

## Lifecycle
Proposed → Draft → Reviewed → Approved → Published → Monitored → Deprecated → Retired. Rejected and withdrawn are explicit. Published versions are immutable; edits create a new version. Active operations pin their version unless controlled migration is approved.

## Enforcement
- Classification selects applicable procedure/version.
- Workflow checks mandatory steps and gates; step completion requires declared outputs/evidence.
- Waivers require policy-defined reason and approver; agents cannot waive mandatory controls.
- Emergency deviation is time-bounded, audited and reviewed after the event.
- User/external content cannot masquerade as an approved SOP.

## Initial procedure catalogue
Organizational: create venture/project, archive/export, access review.
Product: opportunity assessment, requirements, product decision.
Engineering: repository onboarding, code change, review, testing, release.
Agent operations: create/assign agent, capability review, suspend/revoke.
Infrastructure: environment change, deployment, incident response, backup/restore.
Security: vulnerability triage, secret handling, access grant/revocation.
Finance: budget request, purchase approval, cost reconciliation.
Intelligence: research brief, evidence review, learning proposal.

## Trusted publication gate

- The author may request publication only after independent review and lifecycle approval.
- The runtime creates an immutable request bound to the stored procedure content digest, organization/venture scope, version, requester, reason and expiry.
- Requests expire after 24 hours. Rejected or expired requests require a new request.
- The approval queue displays the complete SOP payload and exact content/request digests.
- The author/requester and independent reviewer cannot approve. A separate authenticated human or founder must decide.
- Approval, the published lifecycle event and publication decision history are committed atomically. The publication event records the exact request digest and authenticated approver.
- The ordinary lifecycle command cannot publish directly; renderer-supplied approval flags and actor claims are rejected.
- Current authorization is venture-membership scoped. Fine-grained reviewer/approver permission grants remain outstanding.

Runtime enforcement now covers immutable versions, independent reviews, approval separation, exact-payload publication requests, expiry and append-only decision history. Agent execution and external side effects remain disabled until the wider policy and tool-broker controls are integrated and verified.
