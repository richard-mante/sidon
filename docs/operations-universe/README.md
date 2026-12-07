# Operations Universe

**Status:** Accepted product direction; implementation depends on the durable workflow and operational-event foundations.

Operations Universe is SIDON's operational observability and exploration experience inside each Venture Environment, with authorized portfolio-level views where appropriate. It gives the founder a live, inspectable view of how work moves through functional departments, agents, workflows and ventures. It is a digital map of actual operations, not a simulated activity dashboard. Its product interaction and visual context follow [Founder Experience Architecture](../product/experience-architecture.md).

SIDON coordinates AI agents and software systems. Departments are functional divisions of that agent organization; this feature does not create human employee management, staff attendance, HR, or people-performance tracking.

## Product experience

The primary desktop experience is an interactive graph with a synchronized timeline and contextual detail panel. It should make it possible to understand:

- Which departments have active work, are waiting, blocked, idle or in an error state.
- Which agents are assigned to a work item and what stage they have reached.
- How work is handed from one department or agent to another.
- Which dependencies, approvals, evidence or external conditions are holding work.
- Where parallel work is progressing and where branches converge.
- Which venture and project a work item belongs to.
- What happened historically, with event playback and an as-of-time view.
- How work outcomes, rework, queue age and bottlenecks change over time.

The graph should support filtering by organization, venture, project, department, agent, workflow, state, risk, time range and event type. Selecting a department, agent, work item or handoff opens a detail view with its current state, assignments, dependencies, event history, relevant SOP/workflow version, evidence, approvals and links to related knowledge.

Desktop is the primary full operational graph surface. Mobile provides a focused operational view: active work, department status, handoff details, blockers, timeline and approval actions permitted to the authenticated user. Both use the same runtime APIs and authorization rules.

## Canonical operational model

Operations Universe is a read/interaction model over SIDON's canonical operational records. It is not a second task tracker and the graph is not the source of truth. It is connected to Knowledge Universe through stable references; operational events are not automatically verified knowledge claims.

Core concepts:

- **Department:** a configured functional division such as Research, Product, Design, Engineering, QA, Security, Operations or Finance. Departments are organizational metadata and routing boundaries, not independent autonomous authorities.
- **Agent:** a versioned SIDON agent identity assigned to bounded work under explicit scope and permissions.
- **Work item:** a durable operation/task with objective, acceptance criteria, risk, organization/venture/project scope, workflow and SOP references, state and outcome.
- **Workflow:** a versioned definition of stages, dependencies, gates, routing rules, checkpoints, retries and recovery behavior.
- **Assignment:** a durable, attributable record assigning a work item or stage to an agent/department.
- **Handoff:** an explicit transfer request and acceptance/rejection between authorized departments or agents, preserving the sending and receiving scopes and the artifact/evidence being transferred.
- **Dependency:** a typed prerequisite relationship between work items or workflow stages.
- **Operational event:** an append-only fact describing a meaningful state change or action, with a stable ID, event type, actor, scope, timestamp, correlation/causation IDs and relevant entity/version references.

Departments may work in parallel. A workflow may fan out, converge, loop for rework, pause for approval or enter recovery. Do not force every operation into a single linear department pipeline.

## Event model and derived state

The operational timeline and graph should be derived from durable events emitted by the workflow/operation services. Initial event vocabulary includes:

- `work.created`, `work.classified`, `work.assigned`, `work.started`
- `work.waiting`, `work.blocked`, `work.resumed`, `work.completed`, `work.failed`, `work.cancelled`
- `handoff.requested`, `handoff.accepted`, `handoff.rejected`, `handoff.withdrawn`
- `dependency.added`, `dependency.satisfied`, `dependency.failed`
- `approval.requested`, `approval.decided`, `evidence.attached`
- `workflow.stage.started`, `workflow.stage.completed`, `workflow.checkpoint.created`, `workflow.retry.scheduled`, `workflow.recovered`

This is an initial vocabulary, not a claim that these events are implemented. Event schemas must be versioned. Event producers derive actor identity and timestamps from trusted runtime context; renderers and agents cannot spoof them.

Department status is a derived summary over its current scoped assignments and workflow states. It must distinguish at least:

- **Working:** one or more active assignments are executing.
- **Waiting:** work is validly queued or awaiting a dependency, handoff, resource or approval.
- **Blocked:** progress cannot continue because an explicit blocker exists.
- **Idle:** no active or queued work is assigned.
- **Error:** a workflow/agent failure needs attention or recovery.

Do not infer that a department is working merely because an agent is online. Do not call a department blocked without a recorded blocker. Show freshness and last-event time; stale telemetry must be visibly stale rather than presented as live.

## Event history, replay and bottleneck analysis

The timeline supports filtering, correlation across departments and replay at a selected point in time. Playback reconstructs a historical view from persisted events; it must not re-run side effects. The interface should expose:

- Handoff wait time and acceptance/rejection history.
- Queue age and time spent in each state.
- Dependency chains and critical blockers.
- Rework loops and retry/recovery history.
- Parallel branch progress and convergence.
- Completion evidence and approval gates.
- Historical department/venture activity, with definitions of each metric.

Metrics must be computed from event timestamps and explicit state transitions. Avoid unsupported productivity scores, agent rankings or department comparisons without a defined and validated measurement model.

## Architecture and integration

- Reuse the Operating Framework's operation records, workflow definitions, policy/approval services and append-only event history.
- Build durable workflow orchestration before presenting the graph as live. Workflow execution needs dependencies, leases, checkpoints, retries, idempotency, cancellation and recovery.
- Add a versioned operational event contract and transactional outbox so domain mutations and emitted events cannot silently diverge.
- Provide scope-safe query/read models for current status, graph neighborhood, timeline, event replay and metrics. Authorization is enforced in the runtime/data layer, not only through UI filters.
- Use a live update transport only after durable event delivery/replay semantics are defined. A reconnecting client must recover missed events from a cursor.
- Keep the graph provider-neutral. Start with the existing local persistence approach and indexed read models; introduce a dedicated graph/event infrastructure service only after measured workload evidence.
- Link to Knowledge Universe through stable IDs: an operation can reference relevant sources, concepts, skills, SOPs and evidence. Operational events may contribute learning evidence, but operational state and knowledge claims remain distinct domains.
- Link to System Universe later for service/tool health and dependency visualization; do not conflate operational workflow state with infrastructure telemetry.

## Security and governance

- Default to organization/venture/project isolation; cross-scope views require explicit audited authorization.
- A graph filter is never an authorization boundary. Node counts, edge labels, summaries, timeline events and metrics must not leak inaccessible records.
- Handoffs cannot widen scope, change risk classification or grant permissions.
- Department routing and agent assignment do not grant tool permissions. Every side effect remains subject to the policy engine, budgets, emergency stop, tool broker and audit.
- Consequential approvals remain human-governed under the existing separation-of-duties rules.
- Preserve immutable event history and correction events; do not silently rewrite past events.
- Source/work-item content is untrusted data and cannot alter policy or execute instructions.

## Delivery sequence and acceptance

**Stage A — operational event and read-model contracts**
- Define department, assignment, handoff, dependency, event envelope and derived-status contracts.
- Define event versioning, actor/time attribution, correlation, causation, scope and retention.
- Acceptance: event schemas are typed/versioned; status derivation is deterministic and tested; no UI-supplied actor/time is trusted.

**Stage B — durable workflow and event publication**
- Implement workflow definitions and execution foundations: dependency graph, leases, checkpoints, retries, idempotency, cancellation and recovery.
- Add transactional outbox and append-only event publication.
- Acceptance: committed state changes have durable corresponding events; replay/retry cannot duplicate side effects; crash recovery preserves workflow state.

**Stage C — scope-safe operational queries**
- Implement department status, assignment, handoff, dependency, timeline, replay and metric queries.
- Acceptance: historical state can be reconstructed; stale clients can resume from cursors; cross-venture isolation is tested for every query.

**Stage D — Operations Universe interface**
- Build desktop graph, synchronized timeline, department/agent/work-item detail, filters and bottleneck inspection.
- Add responsive mobile operations view using the same APIs.
- Acceptance: every visible node, edge, status and metric resolves to real authorized records/events; empty, stale, loading and error states are explicit; accessible list/timeline alternatives exist.

**Stage E — Knowledge and system cross-links**
- Link operations to authorized Knowledge Universe records and later System Universe telemetry.
- Acceptance: navigation preserves scope; knowledge evidence is not confused with workflow state; system health is not inferred from work activity.

Do not build a production graph from mock activity. A small fixture-based design prototype may be used during UI development if it is clearly labeled and cannot be mistaken for live data.
