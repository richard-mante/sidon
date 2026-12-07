# SIDON System Architecture

**Status:** Product experience direction accepted; implementation and technology choices remain evidence-driven.

## Architectural shape

SIDON is a modular platform with explicit domain boundaries and durable asynchronous workflows. Avoid premature microservices. A modular monolith is the initial hypothesis, with isolated workers and model-serving infrastructure where justified.

The founder experience is a first-class architectural concern. SIDON must connect a polished, immersive portfolio and venture environment to real intelligence, governed execution and durable foundations. Neither a generic CRUD frontend nor a disconnected backend-first platform satisfies the product direction.

## Four connected architectural planes

1. **Experience plane:** SIDON Portfolio, Venture Environments, department/agent spaces, graph exploration, analytics, conversations, contextual inputs, navigation, accessibility and design system.
2. **Intelligence plane:** SIDON Central, venture intelligence, Operations Manager, functional departments, agents, Knowledge Universe, memory, skills, procedures, evaluations and controlled learning.
3. **Execution and control plane:** durable operations/workflows, task state, event routing, agent harness, model gateway, scoped tool broker, identity, policies, approvals, budgets, emergency stop and audit.
4. **Foundation plane:** supervised runtime, persistence, organization/venture isolation, artifacts, integrations, search/indexes, secrets, backups, recovery and observability.

The planes communicate through versioned contracts. The renderer is an untrusted presentation client. Conversational interpretation is not authorization. All side effects execute through the governed runtime. The Model Hub is the provider-neutral inference foundation shared by conversations, departments and agents; see [Model Hub Architecture](model-hub.md) and ADR 0018.

## Primary product hierarchy

- **SIDON Portfolio:** entry environment for viewing, exploring, selecting and creating ventures, with portfolio-level insight and SIDON Central conversation.
- **Venture Environment:** coherent operating space for one venture, bringing together overview/intelligence, Operations Universe, Knowledge Universe, departments, projects, conversations and administration.
- **Department and Agent Spaces:** contextual spaces to inspect purpose, capabilities, current work, outputs, evidence and communicate with the relevant intelligence.

The portfolio and venture experience is immersive and graph-driven. Conventional lists, tables, settings and forms remain supporting tools for workflows where they are clearer or more efficient.

## Conversational interaction

Conversation is the default interaction for expressing intent and requesting work. The experience layer resolves authenticated context, interprets intent, retrieves authorized information, asks concise clarifying questions and presents contextual typed inputs when structured values are required.

Accepted requests become durable, scoped operations/workflows. Consequential actions are summarized and require the policy-defined approval. Conversation never grants permissions, changes scope, bypasses budget controls or directly invokes unrestricted tools. Conversations are durable, attributable and linked to resulting operations; agent collaboration is represented through typed tasks, artifacts and events rather than hidden shared chat state.

## Core domain concepts

- **Organization:** founder-owned operating boundary in the private edition; future tenant boundary in SaaS.
- **Venture:** independently operated software business/product context within the founder's organization.
- **Project:** bounded product or operational initiative.
- **Department:** functional routing and communication boundary for agent capabilities; not a human team.
- **Agent definition/run:** versioned software role and one execution against a task.
- **Task/workflow:** bounded unit of work and durable sequence of tasks, decisions, waits and events.
- **Artifact/evidence/decision:** versioned deliverable, supporting observation/source and recorded choice.
- **Skill/procedure/model profile:** versioned capability, governed method or model configuration with provenance and evaluation.
- **Evolution proposal:** evidence-backed change to an agent, skill, component or architecture.

## Coordination

SIDON Central provides portfolio-level coordination and shared platform capabilities within explicit authorization. The Operations Manager coordinates venture objectives, task decomposition, assignments, dependencies, budgets, events, approvals and reporting. It is not an unconstrained super-agent. Departments provide functional coordination and conversations. Agents collaborate through durable tasks, typed handoffs, scoped artifacts and explicit events.

## Graph boundaries

Knowledge Universe is a provenance-aware graph of sources, concepts, entities, claims, relationships and SIDON assets. Operations Universe is an event-derived graph of real work, assignments, departments, agents, handoffs and dependencies. They are connected through stable references but remain separate canonical domains. Graphs are projections over authorized records, never sources of truth or decorative simulations.

## Human boundary

SIDON coordinates AI agents and software systems, not human employees. Human approvals, customer research, professional review and physical tasks remain human activities.

## Data isolation

Every organization-owned record, artifact, memory item, credential reference, conversation and execution context carries an organization scope. Venture-owned resources additionally carry a venture scope. Shared knowledge is explicitly classified and promoted. The future SaaS tenant boundary must be enforced across storage, retrieval, execution, queues, caches, logs, backups and integrations.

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
