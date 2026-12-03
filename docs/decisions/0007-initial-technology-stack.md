# ADR 0007 — Initial Technology Stack

- **Status:** Open
- **Date opened:** 2026-12-03
- **Decision owners:** SIDON project owner
- **Related specification:** [Technical Foundation Evaluation Plan](../architecture/technical-evaluation-plan.md)

## Context

SIDON needs a Linux-first desktop application, a supervised local runtime, durable workflows, local-first persistence, a provider-neutral model gateway, policy-enforced tool execution and a path to optional remote workers.

The product constraints are established, but the initial technology stack has not been accepted. Existing references to Tauri 2, TypeScript, Rust, SQLite, Temporal, LangGraph, Mastra, Ollama and llama.cpp are candidates—not commitments.

## Decision

No complete technology stack is selected by this ADR yet.

Candidates will be evaluated through reproducible technical spikes and the required end-to-end architecture proof described in the Technical Foundation Evaluation Plan. The selected stack and its boundaries will be recorded here when sufficient evidence exists.

## Decision areas

The evaluation must cover:

1. Desktop shell and native host.
2. Portable core and runtime language.
3. Durable workflow orchestration.
4. Local relational persistence and artifact storage.
5. Agent harness and orchestration framework.
6. Provider-neutral model gateway and local inference.
7. Linux execution sandbox and tool broker.
8. Local IPC, runtime identity and secret storage.
9. Packaging, updates, backup and recovery.

## Acceptance requirements

A candidate stack cannot be accepted until the relevant spikes demonstrate:

- Linux-first operation on the agreed test environment.
- Authenticated UI/native-host/runtime boundaries.
- Durable task state and recovery after forced runtime termination.
- Policy enforcement independent of model output and UI controls.
- Venture-scoped data access with negative isolation tests.
- Inspectable traces, tool calls, model usage and approvals.
- A credible local-first path with optional remote execution.
- Reproducible setup, tests, operational measurements and documented limitations.

Security failures or violations of accepted product constraints disqualify a candidate regardless of its aggregate score.

## Consequences

- Implementation should remain limited to technical spikes and the narrow vertical proof until the foundational decisions are accepted.
- Technology references in other documents remain provisional.
- The decision register must be updated when this ADR is accepted or superseded.

## Revisit triggers

Reopen the accepted stack if target hardware, Linux support requirements, security findings, workload measurements, licensing, ecosystem health or SaaS deployment needs materially change.
