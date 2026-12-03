# Technical Foundation Evaluation Plan

**Status:** Proposed evaluation plan  
**Owner:** SIDON project owner  
**Purpose:** turn the accepted product constraints into evidence-backed technology and interface decisions before implementation.

This document does not select the final stack. It defines how candidates will be compared, which capabilities must be proven, and the order in which technical decisions should be made.

## 1. Non-negotiable constraints

Every candidate must be evaluated against the following product requirements:

1. **Founder-first and private by default:** the initial deployment serves one founder-controlled organization, not a public multi-tenant service.
2. **Software-first and agent-only:** SIDON coordinates agents and software systems; it does not manage people or assume authority over physical operations.
3. **Linux-first desktop:** the first supported experience is a native-feeling Linux desktop application.
4. **One durable runtime:** desktop and future Android clients are control surfaces for the same persistent organization and workflow state, not separate brains.
5. **Local-first, hybrid-capable:** local data and local execution are first-class; remote models and workers are optional, policy-controlled capabilities.
6. **Controlled autonomy:** models cannot authorize their own actions. All side effects pass through an external policy and tool-enforcement boundary.
7. **Durable and recoverable:** work must survive UI closure, runtime restart, process crashes and interrupted network access.
8. **Observable and auditable:** task traces, model versions, tool calls, data scopes, approvals, costs and outcomes must be inspectable.
9. **Portable core:** domain rules and workflow contracts must not depend on React, Tauri, a specific model provider or one operating system.
10. **Evolution without self-authorization:** SIDON may propose and test changes in isolation, but cannot weaken its own governance or silently replace production controls.

A candidate that violates a non-negotiable constraint is disqualified regardless of its convenience or popularity.

## 2. Evaluation principles

- Prefer the smallest architecture that can satisfy the requirements with clear boundaries.
- Start with a modular monolith; introduce separate services or workers only for a measured isolation, reliability, scaling or resource reason.
- Prefer boring, well-supported components for persistence, migrations, authentication and process supervision.
- Keep provider-specific and framework-specific code behind replaceable adapters.
- Do not select a framework merely because it makes a demo easy. Evaluate operational behavior, recovery, testing and long-term ownership.
- Benchmark on the actual target hardware and supported Linux environment.
- Record versions, configuration, test fixtures, measurements and known limitations so results can be reproduced.
- A spike proves a narrow technical claim; it does not automatically prove production readiness.
- Keep security-critical enforcement outside the model and outside UI-only controls.

## 3. Candidate evaluation scorecard

Score each candidate from 1 (poor) to 5 (strong). Attach evidence and confidence to every score; do not use an unsupported subjective total as the sole decision.

| Criterion | Weight | What to measure |
|---|---:|---|
| Security and isolation | 20% | Least privilege, attack surface, credential handling, sandbox compatibility, policy enforcement |
| Reliability and recovery | 15% | Crash behavior, restart recovery, durable state, backup/restore, failure modes |
| Local-first fit | 15% | Offline operation, Linux support, local data ownership, resource footprint |
| Functional fit | 15% | Required workflow, agent, desktop or storage capabilities without excessive custom code |
| Maintainability | 10% | Upgrade path, ecosystem health, debugging, documentation, dependency risk |
| Portability and future SaaS | 10% | Provider/OS independence, clean contracts, migration path, tenant isolation potential |
| Performance and resource use | 10% | Latency, memory, CPU, disk, concurrency and throughput on target hardware |
| Licensing and operational cost | 5% | License compatibility, hosting/provider cost, support burden and exit cost |

A weighted score informs the decision but does not override a security failure, missing required capability or unacceptable lock-in. For close results, prefer the simpler option with the more credible migration path.

## 4. Architecture decisions to validate

### A. Desktop shell and native host

**Candidates to compare**
- Tauri 2.
- Electron as a control candidate where its ecosystem or native behavior materially changes the result.

**Spike**
- Launch a minimal desktop workspace on the target Linux distribution.
- Verify window lifecycle, tray/background behavior, notifications, deep links, filesystem permission boundaries and packaging.
- Measure idle and active memory, startup time and package size.
- Verify that closing the UI does not accidentally terminate or orphan a runtime.
- Demonstrate that frontend code cannot invoke arbitrary native capabilities.

**Decision evidence**
- Working prototype, Linux packaging notes, permission model, lifecycle diagram and resource measurements.

### B. Portable core and runtime language

**Candidates to compare**
- TypeScript/Node.js runtime and domain packages.
- Rust runtime or Rust components for specific resource, isolation or native-process needs.
- A deliberate mixed-language design only if the boundary is narrow and the measured benefit justifies the complexity.

**Spike**
- Implement the same small vertical slice in the leading candidates: task creation, state transition, policy check, durable write, event emission and restart recovery.
- Measure implementation complexity, memory, latency, testability, IPC ergonomics and operational packaging.
- Confirm that domain contracts can be consumed independently by the desktop UI and a future Android client.

**Decision evidence**
- A tested domain/API contract, benchmark results and explicit language-boundary rationale.

### C. Durable workflow orchestration

**Candidates to compare**
- A small in-process workflow engine backed by durable database state.
- A workflow framework such as Temporal, evaluated for local single-user deployment as well as future remote workers.
- Other candidates only where they offer a material advantage in recovery, scheduling or human approval waits.

**Spike**
- Execute a workflow with multiple tasks, dependency ordering, a delayed approval wait, retry, cancellation and a simulated process crash.
- Restart the runtime and prove that the workflow resumes from committed state without duplicating irreversible side effects.
- Test idempotency keys, timeout behavior, event ordering and workflow-version changes.
- Measure operational burden and whether a local installation can run without a separately administered server cluster.

**Decision evidence**
- State-machine behavior, crash/recovery test results, operational footprint and migration/upgrade plan.

### D. Local persistence and artifact storage

**Candidates to compare**
- SQLite as the initial local relational store.
- Filesystem-backed artifact storage with content hashes and metadata.
- Optional search/vector indexing only after lexical and relational retrieval needs are measured.
- A server database only when a real hosted or concurrent multi-user requirement exists.

**Spike**
- Model organization, venture, project, task, run, approval, audit and artifact records.
- Test foreign-key and scope enforcement, transactional migrations, concurrent reads/writes, WAL behavior, backup while active, restore and integrity checks.
- Test large artifact storage separately from transactional metadata.
- Demonstrate that cross-venture queries are denied by repository/API boundaries and covered by tests.

**Decision evidence**
- Schema proposal, migration test, backup/restore demonstration, query performance and data lifecycle design.

### E. Agent harness and orchestration framework

**Candidates to compare**
- A custom typed harness with explicit task contracts and a policy-aware tool broker.
- LangGraph, Mastra or another framework as an optional orchestration layer, not as the authority for permissions.

**Spike**
- Run a bounded agent task with structured input/output, tool allowlists, context references, budgets, timeouts, retries and cancellation.
- Simulate prompt injection in a retrieved document and prove it cannot override tool policy.
- Prove that tool arguments are re-authorized at execution time.
- Compare trace completeness, deterministic testing, framework coupling and the effort required to support durable workflows.

**Decision evidence**
- Agent run contract, tool-broker enforcement tests, trace sample and dependency/coupling assessment.

### F. Model gateway and local inference

**Candidates to compare**
- Provider-neutral model gateway owned by SIDON.
- Local inference adapters such as llama.cpp and Ollama.
- Remote provider adapters behind the same gateway.
- Model routing based on measured task quality, policy, latency, availability and cost.

**Spike**
- Run a fixed task suite against at least one local model candidate and one permitted remote candidate.
- Measure task quality, structured-output validity, tool-call compliance, latency, memory/CPU use and cost.
- Test offline behavior, provider outage, timeout, fallback and data-policy denial.
- Verify that provider credentials never enter the UI bundle, prompts, agent-visible context or logs.

**Decision evidence**
- Reproducible benchmark suite, hardware profile, model registry fields and routing policy.

### G. Linux execution sandbox and tool broker

**Candidates to compare**
- OS-native restrictions such as namespaces, seccomp, Landlock and bubblewrap where supported.
- Rootless containers where available and justified.
- A constrained workspace-only execution mode for the earliest prototype.

**Spike**
- Execute untrusted generated code with no access to owner credentials, unrelated home-directory files or unrestricted network.
- Test CPU, memory, process, filesystem and time limits.
- Test package installation in a disposable workspace.
- Verify that sandbox failure results in denial, not silent fallback to unrestricted execution.
- Document kernel and distribution compatibility constraints.

**Decision evidence**
- Threat model, attack tests, supported-platform matrix and explicit capability policy.

### H. Local IPC, identity and secret storage

**Candidates to compare**
- OS-native local sockets with peer-identity checks where available.
- A narrowly bound local transport with mutual authentication only if a socket is unsuitable.
- OS keyring/secret service integration for credentials and encryption keys.

**Spike**
- Verify runtime identity, client authentication, protocol version negotiation, replay resistance and authorization for each command.
- Attempt access from another local user and an untrusted local process.
- Test credential storage, rotation, revocation and recovery after keyring lock/unavailability.
- Confirm no unauthenticated localhost control endpoint exists.

**Decision evidence**
- IPC threat model, protocol contract, negative security tests and key lifecycle.

## 5. Required end-to-end architecture proof

Before broad product implementation, build one narrow vertical slice:

1. Desktop UI connects to a supervised local runtime.
2. Owner creates a bounded task in a founder organization and a venture.
3. Runtime persists the task and creates a trace.
4. A single agent receives a typed task contract and scoped context.
5. Agent requests a tool action through the broker.
6. Policy engine authorizes or blocks the action independently of the model.
7. Runtime records the result, evidence, usage and artifact references.
8. Owner can inspect the trace and stop the run.
9. Runtime is forcibly terminated and restarted.
10. UI reconnects and shows correct recovered state without duplicate side effects.
11. A second venture cannot access the first venture's private records.
12. An external consequential action remains blocked until an approval bound to its exact payload is granted.

This proof should use a harmless local task and synthetic data. It must not require a production integration or a real financial transaction.

## 6. Required quality gates

A technology decision cannot be marked accepted until:

- The spike runs from documented setup instructions.
- The test scenario and target hardware/software versions are recorded.
- Security and failure cases are tested, not only the happy path.
- Resource use and operational complexity are measured.
- Known limitations and rejected alternatives are documented.
- The migration or replacement path is understood.
- The decision is recorded in an ADR and the decision register is updated.

A production implementation additionally requires automated tests, structured diagnostics, backup/recovery behavior, dependency review and a clear owner-facing failure state.

## 7. Recommended decision sequence

1. Confirm target Linux test environment and minimum hardware profile.
2. Prove desktop shell ↔ native host ↔ supervised runtime lifecycle.
3. Prove local IPC authentication and process ownership.
4. Prove persistence, migrations, backup and crash recovery.
5. Prove policy enforcement and exact-payload approval.
6. Compare workflow orchestration approaches.
7. Compare agent harness approaches.
8. Compare model gateway and local inference candidates on target hardware.
9. Prove sandbox isolation for code and untrusted content.
10. Accept the first technology ADR only after the end-to-end proof.

This order reduces the risk of building agent features on top of an insecure or non-durable foundation.

## 8. Explicitly deferred

The following are not prerequisites for the first vertical slice:

- Public SaaS tenancy, billing and customer provisioning.
- Microservices and Kubernetes.
- A custom Linux distribution or kernel.
- Autonomous live model-weight updates.
- Unbounded agent swarms.
- Wake-word voice activation.
- Android as a second runtime.
- Vector databases before retrieval benchmarks justify them.
- A large catalog of integrations before the first pilot workflow is selected.

## 9. Open decisions

This plan does not silently resolve:
- First pilot venture and workflow.
- Supported Linux distributions and desktop environments.
- Minimum supported hardware and local model expectations.
- Runtime foreground/background default.
- Numeric budgets, concurrency and approval thresholds.
- Local/remote data-processing defaults.
- Backup destination, retention and deletion rules.
- Benchmark thresholds for accepting or rolling back changes.

These remain tracked in [the open questions register](../../planning/open-questions/README.md). The final technology choices belong in ADR 0007 after the required evidence exists.
