# ADR 0016: Task-Oriented Desktop Interaction Model

> Scope clarification: this ADR remains useful for task/record behavior and desktop interaction primitives. Its dashboard-first and form-heavy framing is superseded by ADR 0017, which defines the overarching immersive portfolio, venture and conversation-first product experience.

- Status: Accepted
- Date: 2026-12-07

## Context

SIDON is a founder command workspace for coordinating independent software ventures, governed operations and AI agents. The interface must make real work, blockers, decisions and evidence easier to understand than a collection of disconnected CRUD pages. The founder's accepted primary experience is now defined by ADR 0017: immersive portfolio and venture environments, graph-driven exploration and conversation-first interaction.

The first desktop implementation placed most capabilities in one long screen and exposed many create/edit forms inline. This made navigation unclear and gave complex workflows insufficient focus.

## Decision

### Navigation and routes

Keep Vite + React + Tauri. Use React Router v7 with hash-based URLs for reliable desktop deep links and refreshes.

The following routes are implementation-level destinations, not a mandate for a conventional dashboard or the complete top-level information architecture. The portfolio and venture environments defined in ADR 0017 govern how these destinations are composed and discovered. Initial route map:

- `/dashboard` — portfolio and runtime overview.
- `/work` — founder work queue and task records.
- `/operations` — governed operation lifecycle.
- `/ventures` — workspace and venture setup.
- `/procedures` — SOP registry and lifecycle.
- `/approvals` — approval work.
- `/identity` — founder-controlled governance identities.

Routes organize product domains. Tasks organize work across those domains. The work queue is a first-class destination, not merely a dashboard widget.

### Task interaction model

A task should progressively gain the following capabilities as the runtime supports them:

- Objective, context, expected outcome and acceptance criteria.
- Organization, venture and project scope.
- Owner/agent, priority, status and scheduling metadata.
- Subtasks, dependencies, parallel branches and workflow checkpoints.
- Evidence, deliverables, execution history and audit references.
- Approval gates, blockers, retries, cancellation and recovery.

The UI must display only persisted, authorized runtime data. It must not invent agent activity, progress, assignments or completion states. Until execution and assignment contracts exist, the interface must clearly identify a task as a persisted queued record.

### Interaction surfaces

- Conversation is the default surface for expressing intent and requesting work. Ask concise clarifying questions and show contextual typed inputs for missing structured values.
- Use full-viewport drawers for dense structured configuration, bulk editing and complex workflows where a form is genuinely clearer; do not force routine actions through unnecessary forms. The background receives a viewport-wide dim and blur; the drawer owns its own scroll area, header and action footer.
- Use dialogs for focused secondary actions and confirmations.
- Use alert dialogs for destructive or irreversible actions.
- Use detail drawers for contextual records, evidence and history when a separate route is unnecessary.
- Keep authentication and first-run setup as dedicated screens.
- Preserve draft input when a drawer is dismissed unless the user explicitly discards it.

### Component system and motion

- Use shadcn/ui source-owned components in `apps/desktop/src/components/ui`.
- Use Animate UI primitives for supported animated interactions, with Motion as the animation engine.
- Use Hugeicons as the only icon family.
- Use Tailwind CSS v4 utilities for new UI styling. Legacy styles are temporary migration debt and must be removed as each feature is migrated.
- Use Zod schemas at UI boundaries and retain runtime-side validation as the authoritative enforcement layer.
- Respect keyboard navigation, focus trapping/restoration, accessible names and reduced-motion preferences.

## Migration strategy

Apply ADR 0017 as the overarching product experience and use this ADR for task-oriented details. The portfolio and venture shells, Knowledge/Operations graph surfaces and conversational interaction must be designed as one coherent product.

Migrate incrementally without discarding working runtime integrations:

1. Establish shared design tokens, primitives, routing and navigation.
2. Move primary task, venture, operation, SOP and identity workflows into drawers.
3. Split the monolithic application component into route and feature modules while preserving behavior.
4. Rebuild each feature view with the shared component system and task-oriented information hierarchy.
5. Remove legacy CSS only after each feature has been migrated and visually checked.

## Security boundary

Client-side navigation and hidden controls are presentation only. Identity, venture membership, permissions, policy, approvals and side effects remain enforced by the local runtime. UI state never grants authority.
