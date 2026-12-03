# SIDON System Architecture

**Status:** Proposed baseline. Implementation choices remain provisional until validated by technical spikes and ADRs.

## Architectural shape

Start as a modular platform with explicit domain boundaries and durable asynchronous workflows. Avoid premature microservices. A modular monolith is the initial hypothesis, with isolated workers and model-serving infrastructure where justified.

## Logical layers

1. **Experience:** founder command centre, venture workspaces, task views, agent registry, research, approvals and reporting.
2. **Control plane:** organization and venture boundaries, identity, policies, approvals, budgets, scheduling and audit.
3. **Workflow and coordination:** durable workflows, task state, event routing, agent orchestration, retries and checkpoints.
4. **Agent runtime:** standardized harness, context assembly, model routing, tool execution, structured outputs and evaluations.
5. **Intelligence and evolution:** organizational knowledge, memory, skills, benchmarks, model registry, learning proposals and controlled system improvements.
6. **Integration:** APIs, webhooks, MCP-compatible tools, scheduled sync and external agent protocols where justified.
7. **Data and infrastructure:** relational records, search/vector retrieval, object storage, secrets, isolated execution and observability.

## Core domain concepts

- **Organization:** founder-owned operating boundary in the private edition; future tenant boundary in SaaS.
- **Venture:** independently operated software business/product context within the founder's organization.
- **Project:** bounded product or operational initiative.
- **Agent definition/run:** versioned software role and one execution against a task.
- **Task/workflow:** bounded unit of work and durable sequence of tasks, decisions, waits and events.
- **Artifact/evidence/decision:** versioned deliverable, supporting observation/source and recorded choice.
- **Skill/model profile:** versioned procedure or model configuration with provenance and evaluation.
- **Evolution proposal:** evidence-backed change to an agent, skill, component or architecture.

## Coordination

The Operations Manager coordinates objectives, task decomposition, assignments, dependencies, budgets, events, approvals and reporting. It is not an unconstrained super-agent. Agents collaborate through durable tasks, typed handoffs, scoped artifacts and explicit events.

## Human boundary

SIDON coordinates agents and software systems, not human employees. Human approvals, customer research, professional review and physical tasks remain human activities.

## Data isolation

Every organization-owned record, artifact, memory item, credential reference and execution context carries an organization scope. Venture-owned resources additionally carry a venture scope. Shared knowledge is explicitly classified and promoted. The future SaaS tenant boundary must be enforced across storage, retrieval, execution, queues, caches, logs, backups and integrations.

## Technology candidates — not decisions

- UI: React; evaluate Tauri 2 for Linux desktop.
- API/runtime: TypeScript or Rust components as justified by benchmarks.
- Data: SQLite for local-first baseline; evaluate server database needs for future hosted deployment.
- Durable workflows: evaluate Temporal and alternatives against local operation needs.
- Agent orchestration: evaluate LangGraph, Mastra and a custom typed harness.
- Integrations: APIs, webhooks, MCP; A2A only for meaningful interoperability.
- Observability: OpenTelemetry-compatible traces, logs, metrics and cost records.
- Local inference: evaluate Ollama and llama.cpp; GPU serving only where hardware justifies it.

No candidate is accepted until an ADR records trade-offs and evidence.
