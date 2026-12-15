# SIDON completion gates

Updated: 2026-12-14

This document defines what must be true before SIDON can be called complete. "Complete" means the agreed first usable SIDON product is implemented, integrated, verified and usable on the target desktop platform; it does not mean every future idea or autonomous capability has shipped.

## Current verified position

The current implementation branch is `implementation/agent-run-leases`, tracked by PR #179. The branch contains governed agent-run leases, durable authorization and invocation receipts, a version-pinned adapter registry, and the first-class organization/venture project metadata registry (schema 24).

The project registry is metadata only. There is not yet a trusted local repository-root registration flow or a production repository-inspection adapter. Tests have been authored in this branch, but they have not been executed in the current development environment. Do not treat authored tests as passing verification.

## Completion gates

### Gate 1 — Reproducible build and regression baseline

- [ ] Install from a clean checkout using the documented package manager and lockfiles.
- [ ] Run workspace typechecks, unit/integration tests, and production builds.
- [ ] Run the Rust/Tauri compile and desktop packaging checks on Linux.
- [ ] Fix all regressions introduced by the agent-run, project-registry and native bridge work.
- [ ] Record exact commands, environment prerequisites, results and known skips.
- [ ] Ensure a fresh local database migrates from the supported starting schema to the current schema and can reopen cleanly.

Exit condition: a clean checkout can be built and the required tests pass reproducibly. No claim of completion based solely on code review or authored tests.

### Gate 2 — Trusted local project registration

- [ ] Add a native folder-selection flow for desktop, using the supported Tauri v2 dialog integration (or an equally safe native equivalent).
- [ ] Native code, not renderer input or an agent, owns the selected directory path.
- [ ] Canonicalize the selected root and reject missing, non-directory or unsupported locations.
- [ ] Persist a private root registration linked to a project, with an opaque root ID exposed to the runtime.
- [ ] Support listing, revoking and revalidating registrations; never return absolute paths to agent prompts or ordinary renderer state.
- [ ] Bind root identity and registration version to access authorization so revocation invalidates future reads.

Exit condition: a founder/authorized project manager can select a folder and explicitly associate it with a project; no arbitrary path can be supplied by an agent or renderer to gain access.

### Gate 3 — First production agent capability: read-only repository inspector

- [ ] Register a production adapter for repository inspection using the existing version-pinned adapter registry and invocation broker.
- [ ] Enforce strict root containment, relative-path-only requests, traversal rejection, symlink escape protection and safe file-open semantics.
- [ ] Bound depth, file count, per-file bytes, total bytes, and execution time.
- [ ] Read regular files only; do not execute code, invoke a shell, write files, install dependencies or access network resources.
- [ ] Exclude or redact credentials, tokens, private keys, environment files and other sensitive content before evidence is stored or sent to a model.
- [ ] Return structured file inventory, summaries, hashes, warnings and source references so findings can be traced.
- [ ] Ensure authorization binds project, root registration/version, relative paths, limits, adapter reference/version and exact payload digest.
- [ ] Prove replay prevention, idempotency, unknown-outcome reconciliation, cancellation and revocation behavior.

Exit condition: an approved agent can inspect only a registered project, return traceable findings, and cannot mutate or escape the approved root.

### Gate 4 — End-to-end governed agent workflow

- [x] Connect project-scoped operations and assignments to real project records; validate active project identity/scope at operation creation, assignment creation, lease acquisition, heartbeat and tool invocation.
- [ ] Complete the lifecycle: create agent/profile, grant scoped permission, assign work, approve, claim lease, execute adapter, record evidence, report result, accept/reject and audit.
- [ ] Make approval, budget ceilings, permission revocation, emergency stop and run expiry effective at every side-effect boundary.
- [ ] Provide durable cancellation and graceful shutdown/checkpoint behavior.
- [ ] Persist artifacts/evidence and make them viewable from the relevant project/venture.
- [ ] Keep uncertain external outcomes in an explicit reconciliation state; never retry them automatically.
- [ ] Keep the first release single-agent execution. Do not widen to multi-agent orchestration until this path is reliable.

Exit condition: a founder can delegate a real, bounded project-inspection task and follow its complete auditable lifecycle in the product.

### Gate 5 — Knowledge Universe integration

- [ ] Turn repository findings into sourced documents, entities, claims and relationships in the project/venture knowledge graph.
- [ ] Preserve provenance: file path (relative), content hash, extraction time, adapter version and evidence reference.
- [ ] Distinguish observed facts, inferred claims and agent recommendations; require review for uncertain or consequential claims.
- [ ] Make knowledge searchable and queryable by SIDON Central and authorized agents with scope-aware access control.
- [ ] Support refresh/re-scan without silently overwriting human-reviewed knowledge.

Exit condition: project knowledge is persistent, searchable, traceable to sources and correctly scoped.

### Gate 6 — Core founder experience

- [ ] Complete onboarding, organization/venture/project setup and membership/role management.
- [ ] Complete the core portfolio and venture navigation so a founder can move from portfolio to venture, project, knowledge and operations without dead ends.
- [ ] Make agent profiles, assignments, run history, approvals, evidence and activity real workflows rather than placeholders.
- [ ] Complete SIDON Central with scoped conversation context, useful model selection and transparent execution/approval states.
- [ ] Ensure the particle-morph/JARVIS surface is connected to real application state and voice/text interaction; visual polish must not hide broken navigation or inaccessible controls.
- [ ] Provide useful empty, loading, error, offline and recovery states throughout the core path.

Exit condition: a founder can complete the primary workflows without developer tools or manual database intervention.

### Gate 7 — Local-first runtime and provider behavior

- [ ] Verify the runtime starts, stops, recovers and communicates reliably with the desktop shell.
- [ ] Make local Ollama the default provider and enforce the free-model-only policy; NVIDIA free API may be an explicitly configured option.
- [ ] Never silently fall back to paid inference.
- [ ] Make provider/model availability, context limits, errors and selected model visible.
- [ ] Verify secrets are stored using the operating system's secure credential facility and are not logged or exposed to the renderer.
- [ ] Verify core local project/knowledge workflows remain usable when offline; clearly mark network-dependent capabilities.

Exit condition: the desktop app behaves predictably with local models and network interruptions, without hidden paid usage or secret leakage.

### Gate 8 — Security, privacy and operational readiness

- [ ] Review authorization boundaries, local socket capability handling, IPC commands, secret storage, file access, data retention and logging.
- [ ] Test organization/venture/project isolation, guest/member/manager/owner permissions and revocation.
- [ ] Verify database backup, restore, migration rollback/recovery strategy and data integrity.
- [ ] Ensure logs and model context do not leak credentials or unrelated personal files.
- [ ] Document threat model, supported platforms, installation, upgrade, recovery and known limitations.

Exit condition: the first release has a documented threat model and passes the security and recovery acceptance tests.

## Explicitly out of the first completion definition

- Multi-agent autonomous orchestration.
- Arbitrary shell execution or general-purpose filesystem access.
- Agents making unapproved external changes.
- Cloud deployment or multi-device synchronization unless separately brought into the release scope.
- Future venture automation modules that are not required for the first founder workflow.

These can be future expansions. They must not delay a secure, useful first SIDON release.

## Recommended implementation order

1. Establish a reproducible build/test baseline.
2. Native trusted folder selection and private root registration.
3. Read-only repository inspector adapter.
4. End-to-end governed assignment/run/evidence workflow.
5. Knowledge Universe ingestion and provenance.
6. Founder-facing workflows and SIDON Central integration.
7. Local-first/provider, security, packaging and recovery acceptance.

A gate is complete only when implementation, tests, desktop behavior and documentation agree. Keep this checklist updated as work lands.
