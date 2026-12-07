# Operations Universe Implementation Plan

**Product baseline:** first-class operational graph and timeline · agent-only departments · event-derived truth · independent venture scopes · desktop-first full graph · focused mobile view.

This plan is subordinate to the Operating Framework and durable workflow engine. Do not implement a live-looking graph before real event production, persistence, replay and authorization exist.

## Workstream deliverables

1. **Department and routing model**
   - Define configurable functional departments and stable IDs.
   - Define department membership as agent capability/assignment metadata, not human staffing.
   - Define routing rules, escalation and permitted cross-department handoffs.
   - Keep department configuration separate from agent tool permissions.

2. **Operational event contracts**
   - Version the event envelope and event payloads.
   - Include event ID/type/version, organization/venture/project scope, actor, occurred/recorded timestamps, correlation ID, causation ID, aggregate ID/version and references to operation/workflow/agent/department.
   - Derive actor and timestamps from trusted runtime services.
   - Define append-only correction/supersession semantics and retention.

3. **Durable workflow and event publication**
   - Implement workflow definitions, dependencies, stage execution, leases, checkpoints, retries, idempotency, cancellation and crash recovery.
   - Add transactional outbox for state mutation plus event publication.
   - Publish events through a replayable cursor-based feed before adding push notifications.
   - Ensure replays never repeat external side effects.

4. **Derived operational read models**
   - Derive department status (working, waiting, blocked, idle, error) from persisted assignments and workflow state.
   - Derive agent workload and work-item/handoff/dependency graph neighborhoods.
   - Build scope-safe timeline, as-of-time replay, queue age, handoff latency, state duration and bottleneck queries.
   - Distinguish current, stale and unknown data.

5. **Desktop and mobile interface**
   - Desktop: interactive graph canvas, department clusters, agent/work nodes, directional handoff/dependency edges, timeline scrubber, filters, detail inspector and accessible table/list view.
   - Mobile: venture switcher, department summary, active work list, blocker/handoff inspection, compact timeline and authorized approval actions.
   - Show provenance for each status and explain why a node has its current state.
   - Avoid fake counters, decorative activity, unexplained productivity scores and status inferred from agent presence.

6. **Knowledge and system cross-links**
   - Link work items to authorized Knowledge Universe sources, concepts, skills, SOPs and evidence.
   - Later link to System Universe service/tool topology and health, without confusing service telemetry with department work status.

## Acceptance gates

- Every displayed department status can be explained from current scoped assignments and durable events.
- Every graph node and edge resolves to canonical records; every handoff has request/acceptance/rejection history.
- Parallel branches, dependencies, rework loops, approval waits and recovery are represented correctly.
- Historical playback reconstructs state without re-executing side effects.
- Cross-venture reads, counts, timeline entries and graph edges are denied by default and covered by tests.
- Reconnecting clients can resume from a cursor without silently losing events.
- Stale or incomplete telemetry is visibly marked.
- Handoffs never grant authority; all tool actions remain policy/budget/emergency-stop gated.
- Desktop and mobile use the same authorized runtime APIs.
- No production graph data is fabricated.

## Implementation order

A. Department, assignment, handoff, dependency and event contracts.  
B. Durable workflow orchestration and transactional outbox.  
C. Replayable event feed and scope-safe operational read models.  
D. Desktop graph/timeline and focused mobile experience.  
E. Knowledge Universe and later System Universe cross-links.

## Explicit non-goals

- Human employee management, HR, attendance or performance scoring.
- A separate task tracker duplicating the Operating Framework.
- A graph database, message broker or streaming platform selected without workload evidence.
- Fake real-time activity or client-generated operational state.
- A linear-only pipeline that cannot represent parallel work, retries or recovery.
