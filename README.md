# SIDON

**A living operating environment for building and running a portfolio of software ventures.**

SIDON is a private, AI-powered operating environment for its founder. Open into an immersive portfolio, enter a venture's own environment, explore its intelligence, operations and knowledge graphs, and communicate naturally with SIDON Central, departments and agents.

Its primary experience is immersive, graph-driven and conversational. Lists, tables, settings and forms are supporting tools. The product experience is specified in [Founder Experience Architecture](docs/product/experience-architecture.md) and accepted in [ADR 0017](docs/decisions/0017-founder-experience-and-conversational-interaction.md).

SIDON is being built for its founder first. The founder will use it in real work, learn where it succeeds and fails, and guide its evolution. Commercial SaaS is a later possibility—not the initial product or a reason to compromise the private system's usefulness.

**Working definition:** SIDON turns objectives into evidence-backed plans and verified outcomes, while continuously improving the systems and agent capabilities that produce those outcomes.

**Long-term ambition:** SIDON becomes the owner's autonomous digital enterprise: an AI employee with a persistent, transparent internet identity that independently discovers and validates opportunities, coordinates owner-approved venture creation, and operates and grows an expanding business portfolio. The [Autonomous Digital Enterprise Vision & Strategic Constitution](docs/vision/strategic-constitution.md) is the foundational product north star. It extends the current founder-first software platform without misrepresenting future capabilities as implemented.

## Product stages

1. **Private platform:** one founder-controlled organization and a portfolio of independent software ventures.
2. **Real-world proving ground:** use SIDON on actual products, customers, infrastructure and operations; measure reliability, cost, quality and required human intervention.
3. **Evolution:** identify limitations, research alternatives, experiment in isolation, improve or rebuild components, benchmark changes and safely promote validated versions.
4. **Commercial readiness:** meet explicit security, isolation, reliability, usability, supportability and cost standards.
5. **SaaS edition:** if justified, let other organizations subscribe and configure SIDON for their own authorized operations.

## Initial scope

- Software product discovery, research, validation, design, engineering, testing, deployment and maintenance.
- Technical operations and software systems that can support organizations across many industries.
- AI agent orchestration, durable workflows, integrations, monitoring, knowledge and evidence.
- Multiple independent software ventures within the founder's private organization.
- Continuous learning and controlled self-improvement.

SIDON does **not** initially operate physical businesses or replace the people and professional expertise required for real-world, regulated or physical operations. It does not manage human employees. It manages AI agents, software systems and automated workflows. Human interaction remains available for founder decisions, customer research, approvals, professional review and tasks that genuinely require people.

## Foundational principles

- Founder-first, private-by-default; commercialization is deferred until proven.
- Immersive, graph-driven portfolio and venture environments; conventional UI supports rather than defines the product.
- Conversation-first interaction with contextual structured inputs; conversation never bypasses authorization.
- Software-first capabilities, adaptable to the technical needs of organizations in different industries.
- Evidence before confidence; real customer behavior before major investment.
- Agents have explicit roles, scoped permissions, budgets and measurable deliverables.
- Agents never grant themselves permissions or approve their own consequential actions.
- Consequential external actions require explicit human authorization.
- Each venture has isolated objectives, projects, memory, credentials, finances, budgets and records.
- Shared specialists and platform capabilities are explicitly scoped and audited.
- Continuous learning is proactive, licensed, evidence-based and evaluated through experiments.
- Self-improvement is versioned, benchmarked, reversible and separated from production.
- SIDON may redesign or rebuild itself, but cannot silently rewrite trusted policies or bypass release controls.
- Local-first ownership with optional remote models and workers under explicit data policy.
- Desktop-first on Linux; Android and voice are companion interfaces to one durable runtime.
- Personal-assistant data, if ever added, remains a separate environment.

## Current status

The latest implementation merge is PR #175 (2026-12-13), with merge commit `fb92cf0ed81d9f2b156dd5aa99d60e5b2138bc46`. SIDON now has a founder-first JARVIS desktop shell, scoped organization/venture foundations, persistent conversations and tasks, agent profiles and governed assignment proposals, plus personal workspaces with a private Knowledge Vault, evidence-backed graph, source inspection and knowledge-grounded personal replies.

The organization runtime is not yet an executing AI workforce. Agent assignments can be proposed and approved, and approved assignments now have durable queued run records. Durable workers, execution leases, crash recovery, the secure tool broker, artifact/evidence records and independent verification are not yet connected. Budget, permission, approval and emergency-stop foundations exist but must be enforced together immediately before each side effect. Department routing, repository onboarding, event-derived Operations Universe and autonomous opportunity discovery remain future work. JARVIS voice, external computer operation and Linux system awareness are also incomplete.

Knowledge Universe is partially implemented: personal ingestion, lexical retrieval, local Markdown vault synchronization, workspace-scoped evidence graphs and personal-assistant retrieval are present. Semantic retrieval and complete venture/agent-run retrieval remain outstanding.

The push workflow run for PR #175's merge commit `fb92cf0ed81d9f2b156dd5aa99d60e5b2138bc46` failed in both runtime and desktop jobs. GitHub returned no job steps or downloadable logs, so the cause is unknown. Local frozen install, tests, typecheck, desktop build, Rust checks and Zorin visual verification have not been confirmed. A merged change or authored test is not proof of a passing build. See [current project state](docs/continuity/current-state.md) for the live handoff and verification evidence.

## Documentation

- Canonical organization operating model: [docs/product/organization-operating-model.md](docs/product/organization-operating-model.md)
- Mandatory AI handoff contract: [docs/continuity/AI-HANDOFF.md](docs/continuity/AI-HANDOFF.md)

- Foundational autonomous enterprise vision and strategic constitution: [docs/vision/strategic-constitution.md](docs/vision/strategic-constitution.md)
- Product vision: [docs/vision/vision.md](docs/vision/vision.md)
- Founder experience architecture: [docs/product/experience-architecture.md](docs/product/experience-architecture.md)
- Founder experience decision: [ADR 0017](docs/decisions/0017-founder-experience-and-conversational-interaction.md)
- Product strategy and lifecycle: [docs/product/product-strategy.md](docs/product/product-strategy.md)
- System architecture: [docs/architecture/overview.md](docs/architecture/overview.md)
- Model Hub architecture: [docs/architecture/model-hub.md](docs/architecture/model-hub.md)
- Local development infrastructure (Zorin OS and optional Docker Compose): [docs/architecture/local-development-infrastructure.md](docs/architecture/local-development-infrastructure.md)
- Desktop-first architecture: [docs/architecture/desktop-first.md](docs/architecture/desktop-first.md)
- Runtime boundary and local IPC contract: [docs/architecture/runtime-boundary-and-ipc.md](docs/architecture/runtime-boundary-and-ipc.md)
- Multi-venture and organization model: [docs/architecture/multi-venture-portfolio.md](docs/architecture/multi-venture-portfolio.md)
- Agent workforce: [docs/agent-system/agent-workforce.md](docs/agent-system/agent-workforce.md)
- Agent harness: [docs/agent-system/agent-harness.md](docs/agent-system/agent-harness.md)
- Intelligence and learning: [docs/intelligence-and-learning/learning-system.md](docs/intelligence-and-learning/learning-system.md)
- Knowledge Universe: [docs/knowledge-universe/README.md](docs/knowledge-universe/README.md)
- SIDON Evolution Engine: [docs/intelligence-and-learning/evolution-engine.md](docs/intelligence-and-learning/evolution-engine.md)
- Controlled autonomy: [docs/security-and-governance/controlled-autonomy.md](docs/security-and-governance/controlled-autonomy.md)
- Security and governance: [docs/security-and-governance/governance.md](docs/security-and-governance/governance.md)
- Financial intelligence: [docs/finance/financial-intelligence.md](docs/finance/financial-intelligence.md)
- Mobile companion: [docs/architecture/mobile-companion.md](docs/architecture/mobile-companion.md)
- Voice experience: [docs/voice/voice-experience.md](docs/voice/voice-experience.md)
- Project-wide implementation blueprint: [planning/implementation/PROJECT-BLUEPRINT.md](planning/implementation/PROJECT-BLUEPRINT.md)
- Implementation plan: [planning/implementation/README.md](planning/implementation/README.md)
- Roadmap: [ROADMAP.md](ROADMAP.md)
- Open questions: [planning/open-questions/README.md](planning/open-questions/README.md)
- Decision records: [docs/decisions/README.md](docs/decisions/README.md)
- Operating Framework: [docs/operating-framework/README.md](docs/operating-framework/README.md)
- Agent Skills and Continuous Learning: [docs/agent-skills/README.md](docs/agent-skills/README.md)
- Procedure library: [docs/procedures/README.md](docs/procedures/README.md)

## AI continuity

Any AI assistant continuing SIDON must begin with [AI-START-HERE.md](AI-START-HERE.md). The repository's [continuity protocol](docs/continuity/README.md), [current project state](docs/continuity/current-state.md) and dated [session logs](docs/continuity/session-log/) preserve decisions and handoffs across conversations. Important project knowledge must not live only in chats.

## Decision status

- **Accepted:** explicitly confirmed product or architecture direction.
- **Proposed:** candidate design awaiting evidence or a founder decision.
- **Open:** unresolved question.
- **Superseded:** replaced by a later decision.
- **Rejected:** considered and intentionally not selected.
