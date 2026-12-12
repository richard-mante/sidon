# SIDON Discovery Decision Register

**Status:** Initial register; decisions are not final unless explicitly marked Accepted.

## Decision status definitions

- **Accepted:** explicitly confirmed direction.
- **Proposed:** recommended option awaiting evidence or founder approval.
- **Open:** requires research, comparison or a founder decision.
- **Rejected:** evaluated and intentionally not selected.
- **Superseded:** replaced by a later decision; retain history and migration rationale.

## A. Product decisions

| ID | Decision | Status | Notes |
|---|---|---|---|
| P-001 | SIDON is a general-purpose AI co-founder and operating environment, not only a private software-venture assistant | Accepted direction | Confirmed in discovery conversation; detailed positioning remains to be written |
| P-002 | SIDON should be usable by external users from the public product's first release | Accepted direction | Requires public-product security, support, privacy and operational readiness |
| P-003 | Target users include individuals, independent professionals, tradespeople, small businesses, founders, developers and organisations | Accepted direction | Personas and market priority still need validation |
| P-004 | SIDON supports human collaborators alongside AI agents | Accepted direction | Collaboration model and limits need design; do not infer HR scope |
| P-005 | SIDON should proactively recommend relevant actions | Accepted direction | Evidence, ranking, controls and interruption policy open |
| P-006 | SIDON supports durable background autopilot and completion/attention notifications | Accepted direction | Runtime topology, mobile limitations and autonomy controls open |
| P-007 | Customer/opportunity discovery and customer lifecycle management are first-class product capabilities | Accepted direction | Legal, privacy, source and outreach constraints required |
| P-008 | Quotes, invoices and payment-provider reconciliation are in scope | Accepted direction | Provider, jurisdiction, tax and accounting model open |
| P-009 | SIDON supports web, desktop and mobile | Accepted direction | Framework and delivery order open |
| P-010 | Founder ventures should use the same platform as external users, with appropriate isolation | Accepted direction | Internal operational privileges and tenant isolation design open |
| P-011 | Full marketing/advertising automation need not be delivered in the first implementation | Accepted direction | Keep extensibility in product and system design |
| P-012 | Discovery and architecture must precede production feature coding | Accepted | This milestone is the current work |
| P-013 | Native desktop and mobile shells should use Tauri 2; do not introduce Capacitor | Accepted constraint | Validate Tauri 2 platform capability per feature; no Capacitor-based native shell |
| P-014 | Next.js is the preferred shared web application candidate | Preferred direction, not final selection | Compare against current React/Vite implementation and validate static/native build constraints |

## B. Existing decisions requiring explicit review

| Existing decision | Existing status | Conflict / required action |
|---|---|---|
| ADR 0009 — founder-first, software-first, agent-only scope | Accepted in current repo | Review and supersede conflicting product boundaries; preserve useful principles such as founder control and venture isolation |
| ADR 0017 — founder-first immersive conversational experience | Accepted in current repo | Re-evaluate as a general experience system; preserve JARVIS presence where useful without forcing it on every persona |
| ADR 0006 — private/local-first/Linux-first autonomy and deployment | Accepted in current repo | Reassess public SaaS, cloud runtime, Android and local execution requirements |
| ADR 0007 — initial technology stack | Open | Evaluate current React/Vite/Tauri implementation against Next.js + Tauri and shared client needs |
| ADR 0018 — provider-neutral Model Hub | Accepted direction | Retain provider-neutral contracts while revisiting current free-only assumptions against public-product sustainability and user choice |
| ADR 0021 — free local speech only | Referenced by current docs | Reassess as product policy; do not silently add paid/cloud processing |

## C. Architecture decisions to investigate

| ID | Topic | Status | Evidence required |
|---|---|---|---|
| A-001 | Canonical identity and workspace hierarchy | Open | Model personal workspace, organisation, business, project, membership and cross-context access |
| A-002 | Public multi-tenant isolation strategy | Open | Threat model and isolation analysis across DB, storage, queues, logs, backups, models and execution |
| A-003 | Web application framework | Open | Compare Next.js and current React/Vite; static export, routing, server boundary and Tauri |
| A-004 | Tauri desktop and Android strategy | Open, constrained to Tauri 2 | Tauri 2 capability/build spikes, native APIs, background restrictions and app-store packaging; Capacitor is excluded |
| A-005 | Cloud/local runtime split | Open | Always-on workflows, local files, offline work, sync, device availability and failure modes |
| A-006 | Primary database topology | Open | Local SQLite, cloud PostgreSQL or other options; tenant isolation, concurrency, migrations and sync |
| A-007 | Durable workflow/orchestration engine | Open | Requirements and candidate comparison; retries, leases, checkpointing, approvals, cancellation, recovery |
| A-008 | Event delivery and notification infrastructure | Open | Transactional outbox, replay, push, email, WhatsApp, SMS and user preferences |
| A-009 | Agent framework and execution sandbox | Open | Tool contracts, isolation, policy enforcement, reproducibility, evaluation and cost |
| A-010 | Knowledge graph and retrieval indexes | Open | Canonical records, provenance, lexical/semantic search, graph traversal and benchmark |
| A-011 | Files and object storage | Open | Shared file references, versioning, permissions, lifecycle, local cache and public cloud |
| A-012 | Communication integration architecture | Open | Official provider APIs, consent, channel limits, webhooks and audit |
| A-013 | Payment and accounting boundaries | Open | Ghana-first and international requirements, provider events, reconciliation and ledger integrity |
| A-014 | Identity, authentication and authorisation | Open | Public signup, organisations, invitations, roles, device trust, step-up and service identities |
| A-015 | Proactive recommendation engine | Open | Signal sources, ranking, evidence, confidence, feedback and notification fatigue |
| A-016 | Opportunity discovery and outreach | Open | Permitted data sources, licensing, privacy, contact policy and opt-out handling |
| A-017 | UI information architecture and design system | Open | Persona flows, adaptive navigation, accessibility and visual research; preferred foundations include Tailwind, Base UI (not Radix), Hugeicons and Sora, subject to current compatibility checks |
| A-018 | Pricing, metering and platform administration | Open | Cost-to-serve, plan limits, billing, support and abuse prevention |
| A-019 | Data lifecycle and portability | Open | Export, retention, deletion, backup, recovery and tenant closure |
| A-020 | Observability and service operations | Open | Traceability, metrics, logs, incident response and tenant-safe support access |

## D. Required decision record template

Every decision that materially affects product scope, architecture, data, security or delivery must include:

1. Identifier, title, date, owner and status.
2. Problem statement and decision drivers.
3. Relevant user requirements and constraints.
4. Options considered, including do-nothing.
5. Evidence and sources.
6. Security, privacy, cost, reliability and maintenance implications.
7. Selected option and rationale, or why decision remains open.
8. Consequences, migration and rollback strategy.
9. Validation plan and revisit triggers.
10. Links to affected diagrams, specifications and implementation packages.

No major technology should be selected solely because it is popular, familiar or already present in the repository.


## E. Additional architecture decisions from security reconciliation

| ID | Topic | Status | Evidence / next action |
|---|---|---|---|
| A-021 | Unified governed execution broker | Proposed | Existing policy, approval, budget and emergency-stop primitives are not connected to a general runtime tool-dispatch boundary. Adopt one broker as the only side-effect path; validate with adapter inventory, threat model and adversarial tests. |
| A-022 | Durable invocation, idempotency and recovery | Open | Define invocation/attempt/lease/outbox records, provider idempotency and unknown-outcome reconciliation before enabling autonomous side effects. |
| A-023 | Public workspace authority and dual control | Open | Generalise founder-only administration to workspace-scoped roles, delegated authority, step-up authentication and dual approval for selected high-impact actions. |

| A-024 | Public platform threat model and security acceptance | Proposed | Initial STRIDE-style asset/threat register added. Validate trust boundaries and mitigations against chosen cloud/local architecture, then convert critical threats into release-blocking tests. |


## F. Workspace authorization architecture

| ID | Topic | Status | Evidence / next action |
|---|---|---|---|
| A-025 | Workspace as the primary tenant and membership boundary | Proposed | Personal and organisation workspaces; organisation/business/project remain distinct concepts. Review the workspace authorization specification and SEC-03 before approving implementation. |
| A-026 | Explicit workspace context for protected requests | Proposed | Remove implicit default-scope authorization; clients select context but server resolves membership, resource ownership and policy. |
| A-027 | Human, worker and integration principal/delegation model | Open | Define principal credentials, delegation chain, scoped capabilities, expiry and revocation; prohibit impersonation and self-approval. |
| A-028 | Cross-workspace sharing and platform support access | Open | Decide shareable resource types, onward-sharing policy, derived-data invalidation and just-in-time support access. |
| A-029 | Organisation/venture to workspace migration | Open | Approve deterministic additive mapping, membership-event preservation, orphan quarantine, shadow parity, cutover and rollback. |


| A-030 | Canonical permission catalogue and role presets | Proposed | Review typed action permissions, role bundles, resource scope, risk overlays, decision reason codes and API contract guidance in [authorization permission catalogue](../security-and-governance/authorization-permission-catalogue.md). |


| A-031 | Authentication independent of workspace membership | Proposed | Make runtime principals workspace-neutral; a valid account must authenticate without an active venture. Workspace discovery and authorization are separate. See the [runtime route authorization audit](../security-and-governance/runtime-route-authorization-audit.md). |
| A-032 | Remove implicit default scope from protected routes | Proposed | `tasks.create`, `tasks.list` and `operations.list` must require explicit context during compatibility; UI defaults must never grant server authority. |
| A-033 | Route-level permission migration strategy | Proposed | Map legacy scope guards to typed workspace/resource permissions via a shared authorization service; migrate route groups incrementally and retain stricter legacy checks until parity. |
| A-034 | Identity and provider utility authorization boundaries | Open | Review store-level identity administration checks and define workspace/data-class attribution, quotas and provider disclosure for model utilities. |


| A-035 | Versioned client migration for workspace-neutral identity | Proposed | Desktop currently consumes `scopes.list.defaultScope` and legacy venture IDs; add a workspace-neutral discovery contract and zero-workspace onboarding before removing principal default scope. See the client compatibility section in the [route authorization audit](../security-and-governance/runtime-route-authorization-audit.md). |
