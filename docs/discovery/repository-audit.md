# SIDON Repository and Implementation Audit

**Audit status:** Initial source/document inspection; incomplete  
**Inspected branch:** `main`  
**Inspected HEAD:** `7f9df28a8a08907af1c1424b2019f34baec67a07`  
**Latest observed merged PR:** #135 — Add founder-facing agent assignment workspace  
**Open pull requests observed:** none in the GitHub search result at audit time  
**Open issues observed:** none in the GitHub search result at audit time

> This report records evidence available from repository files and GitHub metadata. It is not a local build, test, desktop launch, security assessment or full source audit. Recheck branch and CI state before relying on it.

## 1. Executive assessment

SIDON has meaningful foundations across its desktop application, local runtime, organisation/venture scope, persistent conversations, model providers, operations, agent profiles, governance, procedures and knowledge records.

The most important gap is integration: these foundations do not yet form a complete, durable, governed execution lifecycle. In particular, an approved assignment proposal does not start an agent run. A chat response is not an agent execution. The current user experience is primarily a Tauri desktop application, not a completed cross-platform web/mobile/desktop product.

The current product documentation still defines SIDON as private, founder-first, software-first and AI-agent-only. It explicitly excludes physical-business operations and human workforce management. This conflicts with the broader target established for discovery. Those older decisions must be reviewed and explicitly superseded or retained with narrower meaning; they must not remain hidden contradictions.

## 2. Repository shape confirmed from manifests and paths

| Area | Evidence | Current understanding |
|---|---|---|
| Workspace | Root `package.json`, `pnpm-workspace.yaml` | pnpm workspace with `apps/*` and `packages/*` |
| Desktop UI | `apps/desktop/package.json` | React 19, TypeScript, React Router, Vite dev/build, Tailwind CSS 4 |
| Native shell | `native/tauri/src-tauri/Cargo.toml`, `tauri.conf.json` | Tauri 2 and Rust host; frontend dev server is configured at localhost port 1420 |
| Runtime | `apps/runtime/package.json` | Node/TypeScript runtime, SQLite through better-sqlite3, shared contracts and domain package |
| Domain | `packages/domain/package.json` | Separate domain package with operations, agent capabilities, procedures, policy, Model Hub and agent-execution exports |
| Contracts | `packages/contracts/package.json` | Shared Zod-based contracts |
| Package manager | Root manifest | pnpm 12.26.0; Node engine >=24 |
| Local data | Architecture docs and runtime manifest | SQLite is the active local application database |
| Optional service | Root scripts and infrastructure docs | PostgreSQL is an optional Docker Compose experiment, not the active runtime database |

### Important stack discrepancy

The desktop frontend currently uses Vite for its React UI. The user has expressed a preference for a Next.js + Tauri direction and does not want Vite as the application UI platform. This is an unresolved architecture decision, not permission to migrate immediately. We must compare static-export constraints, routing, server-dependent features, Tauri integration, Android packaging, build complexity and shared-client needs before deciding.

The current Tauri configuration points to a compiled frontend directory and a Vite development URL. The Tauri 2 native shell is a real foundation. The repository's current manifests do not establish a completed web deployment or Android app.

## Source-trace correction

A follow-up source inspection of the current HEAD confirms that migration 6 and the persisted assignment proposal store are present. The older implementation-reconciliation document still describes migrations 1–5 and no assignment persistence; that section is stale. The new [source-level runtime trace](source-level-runtime-trace.md) records the exact correction and distinguishes persisted assignment proposals from non-existent end-to-end agent execution. Do not rely on the older reconciliation migration count without updating it.

## 3. Current product definition conflict

Existing README and canonical product documents describe:

- Private, founder-first product for one founder-controlled organisation.
- Portfolio of independent software ventures.
- Software-first research, product, engineering and technical operations.
- AI agents and software systems as the managed workforce.
- No initial operation of physical businesses.
- No human employee-management capability.
- Commercial SaaS only after private-product proof.
- Dark-first, immersive, graph-driven and conversational experience.
- Linux desktop first; Android as a future companion.

The discovery target is broader:

- Publicly usable product for individuals and organisations from the outset.
- Personal workspaces, independent professionals, tradespeople, small businesses, software founders and established organisations.
- Human workers and AI agents collaborating under explicit responsibility and access rules.
- Digital and physical-world business workflows, with qualified human participation where required.
- Customer acquisition, sales, communication, scheduling, quotations, invoices, payment-provider reconciliation and follow-up.
- Web, desktop and mobile experiences connected to one coherent platform.
- Proactive recommendations and durable background autopilot, within explicit governance.
- The founder's own ventures use the same platform capabilities as external customers, with tenant isolation.

These are target requirements for discovery. Their commercial, legal, operational and technical implications still require research and design.

## 4. Existing implementation foundations reported by canonical docs and recent merged work

| Capability | Evidence observed | Current boundary |
|---|---|---|
| Organisation and venture | SQLite organisation/venture stores, membership events and scoped runtime context described in implementation reconciliation | Founder/venture model; broader person/workspace/tenant model not yet agreed |
| Operations | Operation intake, classification, lifecycle transitions and append-only history | Not a complete workflow engine |
| Tasks | Separate task records | Current task shape is minimal and not a full orchestration model |
| Agent profiles | Versioned profiles, skills and capability references | Profile existence does not mean an agent is executing |
| Agent assignment proposals | PR #134 merged; PR #135 adds founder-facing assignment workspace | Proposals can be created and approved/rejected; approval does not start a run |
| Policy/governance | Policy store, permission grants/revocations, approval records, budget and emergency-stop inputs | Current reconciliation says these are not yet joined to a complete side-effect tool broker |
| Procedures | Versioned procedure registry, review and publication workflow | Procedure publication is not procedure execution |
| Conversations | Persistent scoped conversations and direct Ollama/NVIDIA inference | Conversation target labels do not constitute agent routing or durable execution |
| Model Hub | Provider-neutral model and specialist adapter foundations | Catalogue/adapters are not proof of a complete routing, streaming, usage and execution layer |
| Knowledge | Source/document/chunk ingestion, lexical search, entities, claims, evidence and human review | Full vault, semantic retrieval and governed context injection into agent runs remain incomplete |
| Operations Universe | Product specification and event-derived graph direction | Durable workflow/event foundations and complete graph are not established |
| JARVIS presence | Tauri/React particle presence, upstream particle-morph integration and shared conversation experience | Voice, TTS/STT, computer operation and system telemetry are not fully connected |
| Native desktop | Tauri 2/Rust host and authenticated local runtime boundary | Packaging is not confirmed active; native build/visual verification outstanding |
| Mobile | Mobile companion specification | No completed Android client confirmed by this audit |
| Web | No separate web application manifest confirmed | Public web product architecture and deployment remain open |

## 5. Agent execution boundary

Recent PR descriptions and the current implementation reconciliation make the following distinctions important:

1. Agent profiles describe identities and declared capabilities.
2. Assignments bind an objective to a scoped operation, immutable profile version, input references, bounded tool/permission references and execution limits.
3. Founder approval records a decision on the proposal.
4. Approval does not create a run, reserve budget, acquire a lease, activate an assignment or prove work started.
5. A complete run still needs a trusted worker, execution lease, policy-aware tool broker, budget reservation, durable state, evidence/artifact handling, cancellation/recovery and independent verification.

The first assignment/run contracts and pure lifecycle state-machine layer exist in the repository history, but current documentation says the full persistence/runtime/worker chain is not connected. This needs a fresh source-level reconciliation against the exact latest HEAD before architecture is frozen.

## 6. Verification and CI status

The latest observed push workflow for HEAD `7f9df28a8a08907af1c1424b2019f34baec67a07` is:

- Workflow: **Phase 0 checks**
- Run: **48053612034**
- Conclusion: **failure**
- Jobs: `runtime` and `desktop`, both completed with failure.
- GitHub returned no step details (`steps: null`) and no job log URLs.

This is a real failed workflow result, but the available evidence does not reveal the cause. Do not claim that this is a source-code failure or an infrastructure-only failure without logs.

No local install, runtime test, TypeScript typecheck, desktop build, Rust check, Android build, browser deployment or native visual review was executed during this discovery inspection.

## 7. Repository governance and collaboration

- The repository contains a mandatory AI start guide and continuity handoff.
- The handoff says the repository is canonical, contributors must inspect source/migrations/tests, and PRs should be focused and reviewed.
- The user's standing preference is to merge reviewed, safe PRs to main by default; real correctness, security, data-loss and conflict blockers must not be bypassed.
- Branch search returned more than 100 branches across historical documentation, features, fixes and implementation work. There were no open PRs or open issues in the search results at audit time. Branch cleanup is not part of discovery and must not be done without identifying branch ownership and merge status.

## 8. Critical audit gaps to close

- Obtain a full repository file inventory and map package/module ownership.
- Inspect all current source modules, migrations, runtime IPC routes, Tauri commands and tests.
- Reconcile the source against docs that may refer to older commits or migration counts.
- Inspect latest commit history and PRs #128–#135 as a sequence, including actual changed paths.
- Inspect the failed workflow's run/job metadata further if logs become available.
- Determine whether the package lock is consistent with the current workspace manifests.
- Confirm Capacitor is absent from dependencies and source; the current manifest inspection found Tauri and no Capacitor entry, but a repository-wide source/config check remains outstanding.
- Map authentication/session identity, user/organisation/venture scoping and local IPC trust boundaries.
- Trace one real path from conversation request through operation intake, assignment proposal, approval, runtime and any execution worker.
- Map all data stores, migration ownership, backup/export/deletion and local/cloud boundaries.
- Inspect the current design system, page inventory, accessibility and responsive behavior in a running app.
- Confirm actual platform support and build packaging.

## 9. Audit status ledger

| Topic | Status | Evidence / next action |
|---|---|---|
| Product scope | Conflict identified | README, AI start guide, operating model and strategy docs |
| Workspace structure | Partially inspected | Root and package manifests; complete file inventory needed |
| Tauri desktop | Source-inspected | Native manifest/config; native build not run |
| Vite UI | Source-inspected | Desktop manifest; compare target Next.js direction |
| Runtime and SQLite | Partially inspected | Runtime manifest and architecture reconciliation; source walk required |
| Agent assignment | Merged/source-documented | PR #134/#135; trace exact source and state transitions |
| Full agent execution | Not established | Tool broker/worker/run chain still an identified gap |
| Knowledge | Partially implemented | Docs describe ingestion/search/claims; retrieval integration incomplete |
| Operations graph | Designed/partial | Event model and durable workflow prerequisites |
| Voice/computer operation | Designed/partial | JARVIS spec says several paths not connected |
| Android | Designed | No completed client verified |
| Public web/SaaS | Open | Product and deployment architecture not designed |
| CI | Failed, cause unknown | Workflow run 48053612034; job steps unavailable |
| Local verification | Not run | Requires supported founder machine or CI repair |

## 10. Audit conclusion

The right next move is not to replace the current architecture immediately. It is to retain the proven Tauri/runtime/domain foundations while examining whether the existing founder/venture model can be generalised into person/workspace/organisation/business/project contexts, and whether the current local runtime can coexist with a durable cloud execution plane.

The current documentation is not yet a consistent specification for the newly agreed general-purpose product. It should be treated as historical/partially authoritative until the product discovery and ADR review explicitly reconcile it.
