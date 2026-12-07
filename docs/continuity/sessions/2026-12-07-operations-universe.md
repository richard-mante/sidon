# 2026-12-07 — Operations Universe architecture

- Accepted Operations Universe as a first-class SIDON capability: an event-derived operational graph and timeline showing authorized work across AI-agent departments, agents, workflows and ventures.
- Clarified that departments are functional divisions of SIDON's agent organization; this is not human employee management or HR functionality.
- Added ADR 0013, dedicated architecture documentation and a staged implementation plan.
- Defined explicit handoffs, dependencies, parallel work, blockers, approvals, retries, recovery, event replay and department status derived from canonical operational records.
- Required durable workflow orchestration, append-only events, transactional outbox, replayable cursors and runtime-enforced venture isolation before a production live graph.
- Connected Operations Universe to Knowledge Universe through stable references while keeping operational state distinct from knowledge claims.
- Documentation and architecture planning only; no application code, graph UI, workflow engine or tests were implemented or executed in this change.
