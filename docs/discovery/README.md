# SIDON Product & Architecture Discovery

**Status:** Active discovery — not an implementation specification  
**Baseline branch:** `main`  
**Discovery branch:** `discovery/product-architecture-blueprint`  
**Baseline commit inspected:** `696ebacdea4aaa2293f0015ef3bcec6cb6552f85` (expanded source evidence snapshot)  
**Purpose:** establish an evidence-backed, founder-reviewed product and architecture baseline before implementation work resumes.

## Why this work exists

SIDON's intended product has expanded beyond the current founder-first, software-venture operating environment. The target is a general-purpose AI co-founder and operating environment for individuals, independent professionals, small businesses, founders, developers and organisations. SIDON should help people establish a workspace, understand their goals and context, organise people and AI capabilities, discover opportunities, execute authorised work, manage ongoing operations and learn from outcomes.

The existing repository contains useful work. This discovery effort is not a rewrite mandate. It will reconcile existing product decisions, domain models, code, tests, migrations, runtime boundaries and user experience against the broader target. Preserve sound foundations; explicitly identify what must be generalised, extended, replaced or retired.

## Rules of engagement

1. **No feature implementation during discovery.** Documentation, diagrams, research, prototypes and throwaway technical spikes are permitted; production feature code is not.
2. **Evidence before claims.** Distinguish source-inspected, test-verified, runtime-verified, designed, proposed and unknown.
3. **Do not infer completion from a merged PR.** A merged change is not proof of a passing build or a functioning end-to-end capability.
4. **One canonical model per domain.** Reconcile existing records before proposing replacement entities or parallel subsystems.
5. **Decisions are explicit.** Mark items Accepted, Proposed, Open, Rejected or Superseded. Do not silently convert proposals into decisions.
6. **Trust boundaries are architectural.** Identity, scope, permissions, approvals, budgets, audit, revocation and emergency stop must be designed before autonomous side effects.
7. **The product vision is broad; delivery is phased.** Design for the full target while implementing only a small, testable sequence.
8. **All diagrams are editable.** Draw.io source is canonical; exported SVG/PNG is a view, not the editable source.
9. **Every system specification is actionable.** Include responsibilities, boundaries, interfaces, data ownership, lifecycle, failures, security, observability, tests and acceptance criteria.
10. **No implementation begins until the discovery exit criteria are approved.**

## Discovery workstreams

| ID | Workstream | Main questions | Required outputs |
|---|---|---|---|
| D0 | Repository and implementation audit | What exists, where, how connected, and what is verified? | Current-state report, source map, verification ledger, discrepancy list |
| D1 | Product discovery | Who uses SIDON, what outcomes do they need, and what must it do? | Product vision, personas, jobs-to-be-done, capability map, requirements |
| D2 | Market and ecosystem research | Which products solve adjacent problems, where are gaps, and what can SIDON learn? | Competitor matrix, market observations, opportunity hypotheses, citations |
| D3 | Architecture research | Which technical choices satisfy requirements and constraints? | Options analysis, spikes/benchmarks where needed, proposed ADRs |
| D4 | Domain and data modelling | What are the canonical concepts, boundaries, ownership and lifecycles? | Domain map, entity model, state machines, data-flow diagrams |
| D5 | User experience | How do different people accomplish real jobs across web, desktop and mobile? | IA, journeys, user flows, wireframes, polished mockups |
| D6 | Security and governance | What can SIDON observe, decide, change, communicate or spend? | Threat model, permission matrix, risk classes, approval and audit flows |
| D7 | System design | How do all subsystems collaborate and recover? | System architecture, interface contracts, event catalogue, draw.io set |
| D8 | Delivery planning | What is the smallest safe sequence that proves value? | Dependency graph, milestones, acceptance gates, implementation roadmap |

## Canonical discovery artefacts

- [Repository audit](repository-audit.md)
- [Product requirements](product-requirements.md)
- [Product capability map](capability-map.md)
- [Canonical domain model](canonical-domain-model.md)
- [Domain reconciliation](domain-reconciliation.md) — expanded schema, router and CI evidence
- [Decision register](decision-register.md)
- [Research plan](research-plan.md)
- [Initial market and technology research](initial-research-findings.md)
- [Source-level runtime trace](source-level-runtime-trace.md)
- [Diagram and UX artefact register](diagram-and-ux-register.md)
- [User research guide](user-research-guide.md)
- [Technology options matrix](technology-options-matrix.md)
- [SYS-01 system context diagram](../diagrams/drawio/SYS-01-system-context.drawio)
- [UF-01 first-run onboarding flow](../diagrams/drawio/UF-01-first-run-onboarding.drawio)
- [UF-02 goal-to-verified-execution flow](../diagrams/drawio/UF-02-goal-to-verified-execution.drawio)
- [SEC-01 governed execution broker](../diagrams/drawio/SEC-01-governed-execution-broker.drawio)
- [DM-02 execution lifecycle](../diagrams/drawio/DM-02-execution-lifecycle.drawio)
- [Governed execution broker architecture](../security-and-governance/execution-broker-architecture.md)
- [Integration model](../integrations/integration-model.md)
- [Policy decision and approval engine](../security-and-governance/policy-engine.md)
- [Public platform threat model](../security-and-governance/threat-model.md)\n- [Workspace authorization architecture](../security-and-governance/workspace-authorization.md)\n- [Authorization permission catalogue](../security-and-governance/authorization-permission-catalogue.md)\n- [Runtime route authorization audit](../security-and-governance/runtime-route-authorization-audit.md)
- [Workspace-neutral authentication implementation plan](../security-and-governance/workspace-neutral-authentication-plan.md)\n- [SEC-03 workspace authorization model](../diagrams/drawio/SEC-03-workspace-authorization-model.drawio)
- [DM-01 canonical domain model](../diagrams/drawio/DM-01-canonical-domain-model.drawio)

Future artefacts will include the product vision, product strategy, personas and journey catalogue, system context, domain map, architecture specifications, threat model, UX information architecture, screen inventory, mockups, API/event/data contracts, test strategy and phased implementation plan. The capability map is the canonical index connecting product outcomes, delivery priority, current-state evidence, dependencies and acceptance criteria.

## Status vocabulary

- **Source-inspected:** relevant source or documentation was read.
- **Implemented:** code exists; may not have been executed.
- **Merged:** code is present on the inspected branch.
- **Test-verified:** a named automated test actually ran and passed.
- **Runtime-verified:** the capability was exercised in a supported running environment.
- **Designed:** documented target behaviour, not an implementation claim.
- **Proposed:** recommendation awaiting evidence or approval.
- **Open:** unresolved question.
- **Unknown:** insufficient evidence.

## Exit criteria

Discovery is complete only when:

- The repository inventory and critical execution paths are understood.
- Existing features and gaps are mapped to the target product capabilities.
- Target users, problems, jobs, journeys and product boundaries are documented.
- The product capability map and system context are reviewed.
- Core domain concepts and ownership boundaries are agreed.
- Critical workflows have normal, alternate, denied, error and recovery paths.
- All major systems have architecture diagrams and detailed specifications.
- Cross-cutting trust, privacy, security and financial controls are designed.
- Web, desktop and mobile responsibilities are explicit.
- UX direction, responsive information architecture and representative mockups are reviewed.
- Technical decisions are evidence-backed or explicitly left open.
- A dependency-aware roadmap and measurable acceptance criteria exist.
- The founder has approved the baseline.

Until then, the implementation roadmap is provisional and feature coding remains paused.
