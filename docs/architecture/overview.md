# SIDON System Architecture

**Status:** Proposed baseline. Implementation choices are not yet locked.

## Architectural shape
Start as a modular platform with explicit domain boundaries and durable asynchronous workflows. Avoid premature microservices. A modular monolith is a reasonable starting hypothesis, with independently scalable workers and model-serving infrastructure where needed.

## Logical layers
1. **Experience:** command centre, venture workspaces, task views, agent registry, research and boardroom interfaces.
2. **Control plane:** identity, organization and venture boundaries, policies, approvals, task intake, scheduling, budgets, and audit.
3. **Workflow and coordination:** durable workflows, task state, event routing, agent orchestration, retries, and checkpoints.
4. **Agent runtime:** standardized harness, context assembly, model routing, tool execution, structured outputs, and evaluation hooks.
5. **Intelligence:** organizational knowledge, memory, skills, evaluations, model registry, and learning proposals.
6. **Integration:** APIs, webhooks, MCP-compatible tools, scheduled sync, and external agent protocols where justified.
7. **Data and infrastructure:** relational records, search/vector retrieval, object storage, secrets, isolated execution, observability.

## Core domain concepts
- Organization: top-level SIDON operating entity.
- Venture: independently managed business or business candidate.
- Department: functional group of responsibilities.
- Agent definition: versioned role, instructions, capabilities, policies, and evaluation suite.
- Agent run: one execution of an agent definition against a task.
- Task: bounded unit of work with owner, status, inputs, outputs, and acceptance criteria.
- Workflow: durable sequence of tasks, decisions, waits, and external events.
- Artifact: versioned deliverable such as a research dossier, PRD, design, code change, or report.
- Evidence: source, observation, interview record, experiment result, or measured outcome supporting a claim.
- Decision: recorded choice with alternatives, rationale, owner, and consequences.
- Skill: versioned reusable procedure with tests and provenance.
- Model profile: model/provider/runtime configuration with benchmark results and policy constraints.

## Coordination model
The Operations Manager is the central coordinator and dispatcher, not an unconstrained super-agent. It interprets objectives, creates bounded plans, assigns work, tracks dependencies and budgets, routes events, requests approvals, and reports from actual task/evidence records.

Agents should not create arbitrary swarms or bypass the task system. Collaboration occurs through explicit task handoffs, shared artifacts, events, and scoped messages.

## Data isolation
Every venture-owned record, artifact, memory item, integration credential, and execution context must carry an organization/venture scope. Shared platform knowledge must be explicitly classified and promoted; private venture information must not leak into another venture's context.

## Technology candidates — not decisions
- UI: Next.js and React.
- API: TypeScript with Hono or an equivalent typed HTTP layer.
- Data: PostgreSQL, Drizzle, and potentially pgvector.
- Durable workflows: Temporal or a proven alternative.
- Agent orchestration: evaluate LangGraph and Mastra against SIDON requirements.
- Integrations: webhooks, APIs, MCP; A2A only for meaningful external-agent interoperability.
- Observability: OpenTelemetry-compatible traces, logs, metrics, and cost records.
- Local inference: evaluate Ollama and llama.cpp for developer/local use; evaluate vLLM for suitable GPU serving.
- Training: evaluate Unsloth and compatible fine-tuning/evaluation tooling when justified.

No candidate is accepted until an ADR records trade-offs and evidence.
