# 2026-12-08 — Organization runtime reconciliation

## Scope
Inspected `main` at `81ecc56904026ad6b33a96bc34912c079ff735be` after documenting SIDON's founder-confirmed organization operating model.

## Findings
- Existing durable foundations are real: organization/venture scopes, operation intake/classification/transitions/events, agent profile/skill registries, procedure governance, policy/approval stores, persistent conversations, and scoped Knowledge ingestion/search/graph.
- The central gap is connection: there is no durable operation assignment → agent run → governed tool execution → artifact/evidence → independent validation → executive report path.
- Department is not yet a persisted first-class domain entity.
- The basic `tasks` table is separate from operations, has only a `queued` state and no operation/agent/run/dependency links. It must not be mistaken for the orchestration engine.
- Runtime IPC exposes operations, agent profile, procedure, conversation, Knowledge and basic task routes. It does not expose agent assignments/runs, departments, policy grant/approval management, tool broker, artifact repository or repository onboarding.
- Conversation reply is direct model inference with trusted SIDON/venture system context; it is not an operation planner or agent execution call.
- Knowledge records are scoped and source-backed, but retrieval is not yet assembled into a provenance-carrying context package for conversations/agent runs.
- Operations and Agents screens explicitly communicate that current records do not imply execution. Preserve that honesty.

## Artifact
Added `docs/architecture/implementation-reconciliation.md` with the source-level implementation map, canonical relationship gaps, security boundary, recommended first vertical slice, explicit non-goals and verification limits.

## Next engineering slice
Design and implement the smallest durable link from an existing operation to a bounded agent assignment and a durable run, with policy enforcement before tools and evidence/independent verification before completion. Start with read-only repository inspection. First inspect all migrations, contracts, operation/agent/policy stores and native IPC wiring; then define the assignment/run contracts and invariants before changing schema.

## Verification
Source inspection only. No local tests, typecheck, desktop build, Rust check, runtime migration test or visual review ran during this audit. Do not infer successful runtime behavior from source presence.


## First assignment/run domain boundary

- Added shared assignment/run Zod contracts in `packages/contracts/src/agent-execution.ts`.
- Added pure assignment and run lifecycle evaluators with explicit founder authorization, dependency/capability/budget, execution-lease, approval, verification and cancellation guards.
- Added domain tests for both rejected unsafe transitions and valid guarded transitions.
- This does not yet persist assignments/runs, expose IPC, execute models/tools, reserve budgets, implement leases or create a desktop execution workspace.
- Test files are authored but were not executed in this session.
