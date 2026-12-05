# SIDON Operating Framework

The Operating Framework governs how SIDON performs meaningful work. It makes operations repeatable, authorized, observable, recoverable and improvable. It governs AI agents and software systems, not human employees.

## Foundational rule
No meaningful operation is an unstructured model instruction. It is a durable operation, classified, routed through an approved procedure, authorized under policy, executed within scope, verified according to risk and closed with evidence. Controls scale with risk and complexity; an agent cannot lower risk to bypass a gate.

## Five layers
1. Governance and policy: authority, data boundaries, risk, budgets, approvals and prohibited actions.
2. Procedures: versioned SOPs, checklists, standards, quality gates, exceptions and recovery.
3. Workflow orchestration: state, ordered steps, dependencies, scheduling, handoffs, retries and checkpoints.
4. Execution: Operations Manager, specialist agents, tools, integrations and isolated workspaces.
5. Assurance and intelligence: independent verification, evidence, audit, metrics, incident analysis and controlled improvement.

## Universal lifecycle
Intake → classification → assessment → planning → authorization → execution → quality assurance → review/decision → delivery → monitoring/learning. Stages may be combined for low-risk work, but required controls cannot be skipped.

## Registries and records
- Operation Registry: durable operation instances and transitions.
- Procedure Registry: approved, versioned operating procedures.
- Workflow Definitions: reusable sequences, dependencies and conditions.
- Agent Registry: identity, role, scope and lifecycle.
- Skill Registry: versioned capabilities assigned to agents.
- Knowledge System: sourced information and scoped memory.
- Tool Registry: available integrations and capabilities.
- Policy and Approval Service: authorization and exact-payload approvals.
- Evidence and Artifact Store: inputs, outputs, tests and provenance.
- Audit and Experience Store: consequential events and learning records.

These are logical boundaries, not a mandate for microservices. Start with a modular monolith and explicit module contracts.

## Invariants
- Every operation has organization, venture and optional project scope, objective, risk, procedure version, acceptance criteria and outcome.
- Skills, knowledge and role do not grant tool permissions.
- Agents cannot grant themselves authority, approve their own consequential actions or publish unreviewed production procedures/skills.
- Approval is bound to an exact action payload; material changes require renewed approval.
- Cross-venture access is denied by default.
- Completion requires risk-appropriate evidence. Failures and partial outcomes remain visible.
- Procedures, skills and policies are versioned, evaluated and reversible.

## Implementation order
1. Verify Phase 0 runtime foundation.
2. Establish operation, procedure and skill contracts.
3. Implement durable operations, state transitions, checkpoints, approval hooks and audit.
4. Implement registries and organization/venture isolation.
5. Add execution harness, tools and agent workforce.
6. Add experience capture, evaluation and controlled learning.
7. Build founder command centre and first real workflow.

See [Agent Skills and Learning](../agent-skills/README.md).
