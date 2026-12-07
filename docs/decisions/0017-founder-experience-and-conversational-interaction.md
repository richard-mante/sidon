# ADR 0017: Founder-first immersive and conversational product experience

- **Status:** Accepted
- **Date:** 2026-12-07
- **Decision owners:** Founder
- **Context:** SIDON defines a multi-venture portfolio, Knowledge Universe, Operations Universe and agent workforce, but their combined founder-facing experience has not been sufficiently authoritative. The implementation sequence risks treating the command centre as conventional administration built after the execution engine. The founder clarified that SIDON should open into an immersive portfolio, allow entry into visually distinct venture environments, expose operations and knowledge as explorable graphs, and support natural conversation with SIDON Central, departments and agents. SIDON is private and founder-first initially; future commercialization is conditional.
- **Options considered:**
  1. Conventional dashboard and CRUD-first application, with graphs and chat as secondary features.
  2. Immersive, graph-driven portfolio and venture environments, with structured views as supporting tools.
  3. Chat-only application with minimal persistent visual environment.
- **Decision:** Select option 2. SIDON's primary experience is an immersive, graph-driven operating environment. The entry experience is SIDON Portfolio; selecting a venture enters its own coherent Venture Environment; departments and agents have inspectable spaces and contextual conversations. Knowledge Universe and Operations Universe are distinct but connected evidence-backed graphs. Conversation is the default interaction for intent and orchestration, with contextual structured inputs when needed and full forms reserved for genuinely structured or high-density tasks. Conventional lists, tables and settings remain available as secondary tools. The experience is a first-class architectural plane developed alongside trusted runtime capabilities, not postponed until all backend systems are complete.
- **Rationale:** This reflects the founder's intended product, makes the portfolio and venture model tangible, and differentiates SIDON from generic agent dashboards. Conversational interaction reduces unnecessary forms while contextual inputs preserve validation and clarity. A truthful graph-based experience can expose the real operating state rather than hide it behind CRUD pages.
- **Consequences:**
  - docs/product/experience-architecture.md is the authoritative product-experience and interaction specification.
  - Product vision, strategy, architecture overview, portfolio architecture, agent workforce, README, AI continuity and implementation blueprint must align with this decision.
  - Experience, intelligence, execution/control and foundation are four connected architectural planes.
  - Portfolio, venture, department and agent contexts are explicit navigation and conversation scopes.
  - Graphs are projections over canonical records, not sources of truth; Knowledge and Operations remain separate domains.
  - Conversational requests become typed, scoped, durable operations before side effects. Conversation never grants permission or bypasses approvals, budgets, emergency stop or audit.
  - UX is dark-first, premium, futuristic and accessible, with purposeful motion and no simulated activity.
  - Build vertical slices connecting polished experience to real runtime contracts. Do not build an elaborate fake dashboard or postpone the experience until after backend completion.
  - Founder-first private use remains the priority; commercialization remains conditional.
- **Revisit triggers:** Real founder usage shows a different interaction model materially improves outcomes; accessibility/usability testing reveals graph-first navigation is unsuitable for a significant workflow; or productization evidence requires configurable experience modes.
