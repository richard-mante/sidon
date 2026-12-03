# Orchestration Technology Research — Initial Notes

**Research date:** 2026-12-03  
**Status:** Preliminary; no framework selected.

## Questions SIDON must answer

- Can workflows combine deterministic business rules with agentic steps?
- Can long-running runs survive worker restarts and resume after human approval?
- Are retries, timeouts, cancellation, scheduling, and idempotency explicit?
- Can runs be inspected, replayed, traced, and tested?
- Can the runtime support TypeScript, provider-neutral model calls, and isolated tool execution?
- What operational burden and infrastructure cost does each option introduce?

## LangGraph

LangGraph describes itself as a low-level orchestration runtime for long-running, stateful agents. Its documented capabilities include durable execution, streaming, persistence, memory, and human-in-the-loop control. It emphasizes explicit control over graph state and flow, and can be used without adopting the broader LangChain framework.

**Potential fit:** complex agent graphs where SIDON needs detailed control over state transitions, agent handoffs, and human review.

**Questions to test:** TypeScript developer experience, deployment/worker operations, integration with a separate durable business workflow engine, and how much application-level infrastructure SIDON must own.

## Mastra

Mastra provides TypeScript agent and workflow abstractions. Its workflow documentation describes typed steps, branching, parallel execution, loops, suspension, state, streaming, and run recovery. Current documentation also describes durable agent execution.

Mastra announced Temporal support for workflows in May 2026. The integration runs Mastra workflows on Temporal, adding durable execution, retries, scheduling, and state that survives worker restarts.

**Potential fit:** a TypeScript-first developer experience with integrated agent and workflow abstractions; Temporal can be evaluated for durable execution of longer-lived workflows.

**Questions to test:** maturity and stability of durable-agent features, storage/runtime requirements, Temporal integration limitations, and whether the framework's abstractions preserve the control and auditability SIDON needs.

## Temporal

Temporal is a durable execution platform with a broad ecosystem of agent-framework integrations. Its integration catalogue includes both LangGraph and Mastra, among other agent frameworks.

**Potential fit:** long-running business processes that wait on people or external events, need retries and recovery, or must remain durable independently of an agent process.

**Questions to test:** operational complexity, hosting and cost, TypeScript workflow constraints, versioning, and how cleanly SIDON can keep business workflows separate from agent reasoning.

## Preliminary architectural hypothesis

Do not make an early all-or-nothing choice between an agent framework and a durable workflow engine. They solve overlapping but different problems:

- Agent runtime: model interaction, tool use, agent state, structured output, and agent-specific orchestration.
- Business workflow engine: durable lifecycle state, timers, external events, retries, approvals, and recovery across long periods.

A candidate design is to keep SIDON's domain workflow contracts independent, then benchmark:
1. Mastra alone for the first vertical slice.
2. LangGraph for agent-heavy workflows.
3. Mastra or LangGraph hosted inside Temporal for durable venture lifecycle workflows.

This is a hypothesis, not an accepted decision. Build a small proof of concept with the same workflow and compare correctness, recoverability, observability, developer experience, and operational cost before selecting.

## Sources

- LangGraph overview: https://langchain-ai.github.io/langgraph/
- LangGraph reference: https://langchain-ai.github.io/langgraph/reference/
- Mastra workflows: https://mastra.ai/docs/workflows/overview
- Mastra durable agents: https://mastra.ai/docs/harness/durable-agents
- Mastra Temporal integration announcement: https://mastra.ai/blog/introducing-temporal-workflows
- Temporal integrations: https://docs.temporal.io/integrations
