# SIDON Organization Operating Model

**Status:** Founder-confirmed product north star. This document supersedes older descriptions of SIDON as primarily a chatbot, dashboard or disconnected set of modules.

## Product definition

SIDON is a private AI-operated organization workspace for a founder/CEO operating multiple independent software ventures. The founder interacts primarily through one conversational executive interface. Behind it, SIDON coordinates departments, specialized agents, durable operations, venture knowledge, tools and governed workflows.

The founder sets direction, supplies ideas, reviews evidence and recommendations, approves consequential actions and decides priorities. SIDON turns objectives into coordinated work and reports traceable outcomes.

**The chat is the front door. The organization is the product.**

The experience must be coherent and interactive. The founder can inspect and influence real work without manually managing orchestration machinery.

## Non-negotiable boundaries

- Founder-first and private-by-default; SaaS is conditional on real-world proof.
- Software-first: opportunity discovery, research, strategy, personas, use cases, design, engineering, QA, release, marketing, finance and technical operations.
- Workforce consists of AI agents and software systems, not human employees.
- Multiple ventures are first-class; data, knowledge, credentials, objectives, budgets, operations and conversations are isolated by default.
- No fabricated agents, graph edges, activity, research, tool calls, task completion or metrics.
- Runtime policy—not prompts, agent role or UI—authorizes tools and side effects.
- Consequential actions require founder approval bound to exact action, payload, scope and policy version.
- Preserve explicit cloud consent, free/open model preference, local-first operation, audit, budgets and emergency stop.

## Organization model

### Founder / CEO
Sets direction and venture priorities; submits objectives; reviews feasibility, evidence and risk; authorizes venture formation and consequential actions; can question, redirect, pause or stop work within governance rules.

### SIDON Central
Executive intelligence and coordination layer. It understands organization/venture context, interprets objectives, resolves scope, creates durable operations, selects departments and capabilities, coordinates dependencies/handoffs, tracks runtime events, synthesizes findings and presents decisions for the CEO. A Central conversation label does not grant portfolio-wide data access.

### Departments
Departments are functional responsibilities, not human teams or merely navigation categories.

| Department | Responsibility |
|---|---|
| Strategy / Executive | Direction, prioritization, venture thesis and decision briefs |
| Research / Intelligence | Market, competitor, technology and evidence research |
| Product | Personas, problems, journeys, requirements, use cases and validation |
| Engineering | Architecture, repository understanding, implementation and maintenance |
| Quality / Validation | Test strategy, acceptance criteria, verification and risk |
| Marketing / Growth | Positioning, messaging, channels, launch and growth experiments |
| Finance | Cost models, budgets, pricing and financial scenarios |
| Operations | Workflow coordination, dependencies, reporting and execution health |

This is a functional taxonomy, not a requirement to instantiate every department for every task. Activate only what is needed.

### Agents
Agents are specialized software actors with explicit identity, role, capability profile, department and venture scope, versioned skills/procedures, independently granted tools/permissions, assignment, objective, inputs, dependencies, acceptance criteria, budget/limits, cancellation behavior, conversation, execution trace, evidence, artifacts and outcome. Agents collaborate through explicit assignments and handoffs. They cannot self-grant authority, self-approve consequential actions or publish unreviewed production capabilities.

## Multiple ventures

Each venture owns its business thesis, objectives, strategy, products, personas, problem statements, use cases, roadmap, departments, agent assignments, projects, repositories, integrations, knowledge, operations, approvals, artifacts, budgets, financial assumptions, conversations and memory.

Shared capabilities may be reused only through explicit versioning, access policy and provenance. Reuse must not leak private data across ventures. Portfolio views summarize authorized data; they do not merge private contexts.

## Two entry paths, one lifecycle

### Founder-submitted idea
1. Founder explains an idea/objective conversationally.
2. SIDON resolves scope and asks only if essential information is missing.
3. Create durable intake/operation and proposed plan.
4. Relevant agents assess customer problem, market evidence, alternatives, technical feasibility, cost, risk and uncertainty.
5. SIDON presents an executive feasibility brief: recommendation, assumptions, sources, risks, effort/cost and decision required.
6. Founder approves, rejects, requests more research or redirects.
7. Authorized work becomes a venture/workstream with bounded assignments.
8. Agents execute through governed runtime and produce evidence/artifacts.
9. Quality agents validate against acceptance criteria.
10. SIDON reports outcomes, unresolved risks and next decisions.

### Autonomous opportunity discovery
1. Founder enables explicit discovery scope, cadence, source policy and budget.
2. Research agents monitor approved sources and identify customer problems/market gaps.
3. Candidates are deduplicated, scored transparently and stored with evidence and uncertainty.
4. Research, product, engineering and finance assess feasibility.
5. SIDON presents prioritized opportunities and recommendations.
6. No venture formation, external commitment or spending beyond approved limits without required authorization.
7. Approved opportunities enter the same lifecycle as founder ideas.

Autonomous discovery is a future runtime capability; generated ideas are not proof of actual research or monitoring.

## Standard venture/product lifecycle

Intake → discovery → feasibility → CEO decision → venture/product definition → personas and problem statements → use cases and acceptance criteria → planning and dependencies → bounded execution → QA/customer validation → approved release/operation → learning and measured improvement.

Artifacts include research dossiers, feasibility reports, personas, problem statements, use-case specifications, product requirements, architecture decisions, implementation plans, test plans, release notes and post-execution reviews. Every artifact belongs to a venture and links to evidence.

## Repository and project onboarding

The founder must be able to select a folder/repository and ask SIDON to understand it end to end.

1. Founder grants a bounded read scope.
2. Inventory files, manifests, languages, frameworks, package managers, commands, entry points, modules, migrations, tests, docs, CI, deployment config and integrations.
3. Detect generated/binary/ignored files, secrets, symlinks and sensitive content; exclude/redact per policy.
4. Build a source-grounded project map with file/line provenance, dependencies and confidence.
5. Run only safe approved inspection commands in isolation. Dependency installation, project scripts, network access and file modifications each require separate policy/approval.
6. Identify architecture, technical debt, defects, missing tests, security concerns and opportunities; distinguish evidence from hypotheses.
7. Produce project brief, architecture map, current-state report, personas/use cases where relevant and prioritized backlog.
8. Propose a plan and assign bounded work to suitable agents.
9. Engineering agents implement approved changes in isolated workspaces/branches; quality agents test; reviewers inspect diffs and evidence.
10. Report artifacts, changed files, actual test results and remaining risks.

Tools such as Graphify are optional and replaceable. Inspect usefulness, license, security and permissions before installation/use. Never blindly install or execute arbitrary tools. Start read-only and expand privileges only through explicit, auditable authorization.

## Unified founder experience

### Executive conversation
One primary SIDON conversation is the default command surface, with shared context across text and future push-to-talk voice. The composer stays unobstructed; model and scope controls belong in composer/context rather than competing header panels.

### Living organization
Show real venture/context, operations, dependencies, blockers, approvals, departments, assigned agents, execution state, knowledge/evidence and decisions awaiting the founder. This is one coherent environment, not decorative cards or unrelated mini-applications.

### Interactive drill-down
- Venture: strategy, operations, knowledge, projects and conversations.
- Department: responsibilities, assignments, agents, workload, outcomes and knowledge.
- Agent: actual assignment, conversation, permitted context, run, evidence and deliverables.
- Operation: objective, plan, dependencies, events, approvals, artifacts and outcome.
- Knowledge node: sources, claims, provenance, relationships, confidence and review.
- Project: source-grounded repository map and engineering work.

An agent workspace combines conversation grounded in its real assignment, role/scope, objectives, authorized tools, execution timeline, logs, artifacts, knowledge sources, handoffs, blockers and pause/cancel controls. An agent profile or conversation target is not proof the agent is running.

## Knowledge Universe and Operations Universe

**Knowledge Universe** captures what SIDON knows and why: Markdown-compatible source vault, documents/chunks, entities, claims, relationships, evidence, provenance, scope, licensing, confidence, human review, retrieval and graph exploration. Edges derive from canonical source-backed claims; no decorative/invented relationships.

**Operations Universe** captures what SIDON is doing and what happened: objectives, workflows, assignments, dependencies, runs, tool invocations, approvals, budgets, checkpoints, events, handoffs, blockers, retries, cancellation, recovery, artifacts, evidence and outcomes.

They connect: operations consume knowledge and produce evidence, decisions and artifacts; knowledge records provenance of operational findings. Both views derive from canonical records/events.

## Runtime requirements

Real execution requires authenticated scopes; policy-enforced tool broker; constrained execution environments; bounded agent harness; durable workflows with dependencies, leases, checkpoints, retries, cancellation, approval waits and recovery; append-only audit/events; atomic budget reservation; emergency stop and revocation; evidence-backed completion; independent quality checks; supervised background runtime; explicit local/cloud routing and consent; and founder approval for consequential actions.

The model may propose a tool call; only the runtime can authorize and execute it. Autonomy is a bounded policy grant, not a prompt property.

## Delivery slices

| Slice | Outcome |
|---|---|
| 0. Truthful baseline | Inventory code/schema/routes/PRs/tests; map duplicates and gaps; verify founder machine |
| 1. Trusted intelligence | Runtime-owned identity, scope, venture objectives, decisions and provenance-aware retrieval |
| 2. Organization model | Canonical organization, venture, department, agent, assignment and relationship records |
| 3. Real execution | Durable workflows, secure broker, harness, events, approvals, evidence and recovery |
| 4. Knowledge-connected execution | Scoped retrieval in conversations/runs; operations and knowledge connected |
| 5. Repository onboarding | Read-only scan, source-grounded map, use cases/backlog, safe tool discovery and one delegated task |
| 6. Opportunity lifecycle | Controlled research, feasibility, executive briefs and approved venture formation |
| 7. Unified experience | Conversation, living organization, interactive drill-downs and agent workspaces backed by real records |
| 8. Continuous improvement | Measured outcomes, evaluated skills, safe promotion and multi-venture operation |

Every slice requires explicit founder outcome/acceptance criteria, canonical contracts/persistence, scope and authorization, failure/recovery handling, real UI actions, tests for success/denial/isolation/failure/recovery, updated docs and truthful verification. Reviewed safe PRs are merged to main; merge is not test verification.

## Existing foundations to preserve

Tauri 2/React and authenticated runtime boundary; SQLite organization/venture scopes; persistent conversations and Ollama/NVIDIA inference; Model Hub and specialist adapters; operation/task records; agent profile/skill registry; Knowledge source/document/chunk ingestion, lexical search and evidence-backed entity/claim graph; Jarvis particle presence; Base UI + Animate UI.

## Major gaps (verify against live code)

Canonical connected department/agent/assignment/run model; complete secure broker and executable harness; durable multi-agent orchestration and department routing; repository scanning and safe tool installation; Knowledge retrieval in agent runs; event-derived Operations Universe; opportunity discovery; unified live organization UI and agent workspaces; founder-machine verification.

Documentation is not evidence of implementation. Update this section only after inspecting code, migrations, tests and runtime behavior.
