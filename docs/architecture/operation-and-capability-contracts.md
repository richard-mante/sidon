# Operation and Agent Capability Domain Contracts

**Status:** First TypeScript/Zod contract slice; not yet persisted or enforced by the runtime.

## Purpose
Establish typed, validated boundaries for operation intake/records/transitions/approvals/evidence and agent capability/skill definitions before implementing repositories and orchestration.

## Modules
- `packages/contracts/src/operations.ts`: risk, priority, state, intake, scope, procedure reference, acceptance criteria, operation record, transition, approval and evidence-reference schemas.
- `packages/contracts/src/agent-capabilities.ts`: agent/skill lifecycle, skill definition, agent skill assignment, agent capability profile and evaluation result schemas.
- `packages/contracts/src/index.ts`: shared exports.

## Important semantics
- Every operation is organization- and venture-scoped.
- A durable operation pins a procedure version and has explicit acceptance criteria.
- Transitions carry expected record version, prior/target state, actor, reason and timestamp; the domain service must validate allowed transitions. Schema validation alone does not enforce the transition graph.
- Approval binds a specific action type to a SHA-256 payload digest and expiry. The policy service must re-check authorization and digest immediately before side effects.
- Evidence is referenced with provenance and optional content digest.
- Agent profiles list skills, knowledge collections, procedure references, tool references and permission-grant references separately.
- A skill definition has input/output contracts, restrictions, dependencies, provenance and evaluation suite. It does not grant tool permissions.

## Not implemented by this slice
No SQLite tables/migrations, operation repository, transition command handler, policy decision point, approval UI, SOP registry, skill registry, evaluator, learning engine or agent execution is implemented here. These contracts are the first domain boundary, not an operational workflow engine.

## Verification
Runtime tests include schema-level positive and negative cases. Run the repository's standard Node 24/pnpm test and typecheck commands on a functioning CI runner or the founder's Linux machine. No successful execution is claimed by this change.
