# SIDON Founder Experience Architecture

**Status:** Accepted product direction, 2026-12-07  
**Scope:** Private founder edition first. This document defines the intended product experience; it does not claim these capabilities are implemented.

## Product promise

SIDON is a private, AI-powered operating environment for building and operating a portfolio of software ventures. It should feel like entering a living digital environment—not opening a conventional enterprise admin application.

The founder sees the portfolio, enters a venture, understands what is happening, explores what it knows, communicates with its intelligence and directs work. The experience is immersive, graph-driven, conversational and visually exceptional, while remaining practical, accessible, fast and trustworthy.

SIDON's value is turning founder intent into authorized, completed and independently verifiable outcomes—not maximizing agent counts, graphs or dashboards.

## Founder-first strategy

- Build for the founder's real daily use. Do not optimize for hypothetical customers, generic SaaS onboarding or billing.
- The private edition is a serious product, not a disposable prototype. Keep domain contracts, scope isolation and replaceable boundaries clean enough for future productization.
- The founder's actual ventures, preferences, workflows and operating needs determine priorities.
- Commercialization is conditional on real-world value, reliability, security, usability and cost evidence.
- Do not constrain the private product to the lowest common denominator of a future customer edition.

## Primary experience hierarchy

### 1. SIDON Portfolio — the entry environment

Opening SIDON presents the founder's portfolio, not a generic task dashboard.

It provides:
- A visual, explorable collection of ventures with clear identity and status.
- Portfolio-level activity, milestones, risks, opportunities and financial/operational signals where real data exists.
- A way to enter any venture and return to the portfolio without losing context.
- A conversational entry point to SIDON Central for portfolio-wide questions and authorized coordination.
- A clear way to create a venture through conversation, with contextual inputs only when needed.
- Shared platform health and runtime status, visually distinct from venture performance.

Portfolio intelligence may aggregate only information the founder is authorized to see. Cross-venture agent access and data sharing remain denied by default.

### 2. Venture Environment — an immersive operating space

Selecting a venture enters its own coherent environment. The venture has its own identity, context, intelligence, private knowledge, operations, projects, agents, budgets and records.

Its connected perspectives include:
- **Overview / Intelligence:** venture thesis, objectives, progress, meaningful metrics, analysis, risks, decisions and recommendations.
- **Operations Universe:** live, evidence-backed view of departments, agents, assignments, workflows, handoffs, dependencies, blockers, approvals and timeline.
- **Knowledge Universe:** provenance-aware exploration of sources, concepts, entities, claims, relationships, skills, procedures, projects and learning.
- **Departments:** functional agent groups, their purpose, assigned agents, current work, capabilities and conversations.
- **Projects:** objectives, deliverables, milestones, dependencies, decisions and related operational/knowledge context.
- **Conversations:** persistent conversations with venture intelligence, departments and individual agents, connected to scope and resulting operations.
- **Administration:** venture configuration, budgets, integrations, policies, access and other structured settings.

These are synchronized perspectives over shared domain records, not unrelated applications or duplicate task trackers.

### 3. Department and Agent Spaces

A department space explains its purpose, current state, agents, active and waiting work, outputs, knowledge context and history. It provides a conversational channel to the department's coordinating intelligence.

An agent space exposes its versioned identity, responsibilities, limitations, capabilities, authorized tools, current assignment, run history, outputs, evidence, usage and evaluations. Direct agent conversation is available where appropriate, but does not bypass task contracts, runtime authorization or policy.

Departments are functional divisions of the AI-agent organization, not human teams, employee records or attendance systems. Not every capability domain needs a permanently instantiated department or always-on agent.

## Two connected universes

### Knowledge Universe — what SIDON knows

An explorable, evidence-backed graph of sources, documents, concepts, entities, claims, relationships, agents, skills, procedures, projects and ventures. Every node and edge resolves to canonical records, provenance, scope and supporting evidence. The graph is not decorative and must never fabricate density or relationships.

### Operations Universe — what SIDON is doing

An explorable operational graph synchronized with a timeline. It represents real work items, workflow stages, departments, agents, assignments, dependencies, handoffs, approvals, blockers and outcomes. Status is derived from durable workflow state and events, not agent presence or simulated activity.

The two universes are linked through stable identifiers. An operation can reveal authorized knowledge, procedures, skills and evidence used. A knowledge node can reveal related projects, agents or operations. Their canonical models remain separate: knowledge claims are not operational state, and operational events are not automatically verified knowledge.

## Conversational interaction model

**Conversation first; contextual inputs when necessary; full forms only when genuinely useful.**

The founder can express goals and requests in natural language from portfolio, venture, department and agent contexts. Examples:
- "Create a venture for this logistics software idea."
- "Ask Research to investigate this market."
- "Show me what Engineering has been working on."
- "Why are infrastructure costs increasing?"
- "Create a security-review agent with these responsibilities."
- "Compare the roadmap with the evidence we have."

SIDON should:
1. Resolve the current user, organization, venture, project, department and conversation context.
2. Interpret intent and identify the requested answer or operation.
3. Retrieve only authorized context.
4. Ask a concise follow-up when an essential detail is missing or ambiguous.
5. Present contextual input fields for structured values that are easier to provide explicitly, such as dates, budgets, names, files, scope and configuration.
6. Summarize intended action, scope, assumptions and consequences before consequential execution.
7. Route accepted work into durable operations/workflows and the governed agent runtime.
8. Report progress, blockers, approvals, evidence, artifacts and outcomes in the same conversational context.

Do not ask for information already known in authorized context. Do not turn every interaction into a wizard. Do not hide essential choices in an LLM interpretation. Structured inputs must be typed, validated, accessible and bound to the same operation context.

Input presentation rules:
- Use a normal conversational question for one missing detail.
- Use inline/contextual fields when multiple independent structured values are genuinely needed.
- Use a compact step-by-step flow only when the task has a meaningful sequence, review or irreversible commitment.
- Use full forms for dense configuration, bulk editing or repeatable data entry where a form is objectively clearer.
- Provide a clear summary before consequential actions and visible approval where policy requires it.
- Conversation does not grant authority. Side effects pass through the same scope, policy, budget, approval, emergency-stop and audit controls as every other interface.

Conversations are scoped, durable and attributable. Department/agent collaboration is represented by durable operations, typed artifacts and events, not hidden shared model state.

## Visual and interaction design doctrine

SIDON should be distinctive enough that the founder enjoys opening and exploring it every day. It should feel futuristic and premium without becoming a science-fiction prop or sacrificing usability.

### Visual direction
- Dark-first, refined language using graphite/near-black foundations, restrained accent colours, subtle light and depth, and excellent typography.
- A coherent design system for spacing, surfaces, borders, elevation, typography, iconography, charts, graph nodes, states and motion.
- Venture identity may vary through restrained themes or accents without fragmenting the overall product.
- High-quality data visualization and graph layouts that prioritize legibility and meaningful relationships.
- Rich composition without excessive cards, decorative metrics or persistent clutter.
- Light theme and accessibility support remain available; dark-first is not dark-only.

### Motion and spatial interaction
- Motion explains transitions, hierarchy, focus, state changes and relationships.
- Venture entry/exit, graph exploration, contextual panels, agent activity and timeline playback feel fluid and intentional.
- Respect reduced-motion preferences and avoid motion that impairs reading, orientation, performance or accessibility.
- Graphs provide search, keyboard navigation, selection, accessible detail panels and list/timeline alternatives. Graph interaction is never the only way to reach information.

### Trust and visual truth
- Distinguish live, stale, queued, running, waiting, blocked, failed, completed, estimated and illustrative states.
- Every operational status, metric, relationship and evidence indicator derives from authorized records with clear provenance and freshness.
- Empty states are useful, not filled with fabricated data.
- Design prototypes may use fixtures only when explicitly labeled illustrative and separated from production telemetry.
- Never use animation or glowing indicators to imply activity that is not happening.

### Responsive experience
Linux desktop is the primary immersive surface and receives the full portfolio, venture, graph and operations experience. Future Android is a companion to the same runtime and domain model, focused on conversation, notifications, approvals, focused graph exploration and operational awareness. Mobile does not merely shrink the desktop graph.

## Architecture implications

SIDON has four connected architectural planes:

1. **Experience:** portfolio, venture environments, graph exploration, analytics, conversations, contextual inputs, navigation and accessibility.
2. **Intelligence:** SIDON Central, venture intelligence, Operations Manager, departments, agents, Knowledge Universe and controlled learning.
3. **Execution and control:** durable operations/workflows, agent harness, model gateway, tool broker, identity, permissions, policy, budgets, approvals, emergency stop and audit.
4. **Foundation:** supervised runtime, persistence, events, integrations, artifacts, backups, recovery and organization/venture isolation.

The planes communicate through versioned contracts. The renderer is an untrusted client; it never decides authorization. Experience filters do not enforce isolation. Conversational interpretation does not directly execute side effects. All actions pass through the governed runtime.

## Delivery and acceptance

Build progressively as vertical slices:
- Establish coherent portfolio and venture navigation using real existing records.
- Define shared experience contracts, navigation, design tokens and contextual conversation.
- Implement one end-to-end conversational action that creates a durable, scoped operation.
- Connect real runtime status and evidence before presenting live operations.
- Build canonical knowledge records and scope-safe queries before the production Knowledge graph.
- Build durable workflow events and read models before the production Operations graph.
- Add analytics only when definitions, source data, freshness and limitations are explicit.
- Keep illustrative prototypes clearly labeled.

A polished shell without behavior is incomplete. A powerful backend hidden behind generic CRUD is not the intended product. Every vertical slice connects a valuable founder experience to trusted domain behavior.

## Future productization

Future customers may need different workflows, terminology, capabilities, accessibility settings, deployment modes and visual preferences. Preserve configurable contracts and a coherent design system, but do not build public onboarding, billing, tenant administration or generic customization ahead of the founder's proven needs.

## Acceptance criteria

- Opening SIDON presents a useful, beautiful portfolio with venture selection and creation.
- Entering a venture reveals a coherent environment with overview, operations, knowledge, departments, projects and conversations.
- The founder can communicate naturally at portfolio, venture, department and agent levels.
- Missing structured information is collected contextually rather than through unnecessary forms.
- Conversational requests create durable, scoped and inspectable operations rather than untraceable chat-only actions.
- Operations and knowledge graphs are evidence-backed, scope-safe and truthful about live state.
- Conventional lists, tables, settings and forms remain available as efficient secondary tools.
- The experience is responsive, accessible, performant and respectful of reduced-motion preferences.
- All visualized activity reflects canonical records; no fake activity or unsupported metrics are presented as real.
