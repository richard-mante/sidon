# Open Architectural Questions

Foundational product decisions are recorded in ADR 0006 and ADR 0008. This document tracks only questions that remain unresolved.

## Remaining product and governance questions
1. What is the initial venture portfolio and which venture should be the first pilot?
2. Which human roles can approve strategy, spending, external communications, production changes, and model promotion?
3. What are the default per-venture and per-workflow spending limits, including separate limits for recurring and one-off commitments?
4. Which actions may run autonomously, which require review, and which are prohibited?
5. What financial authority thresholds should apply to the founder, venture executives, and delegated agents?
6. Which jurisdictions and industries should be supported first, and what legal, accounting, tax, and regulatory expertise must be involved?

## Desktop and runtime questions
7. Which Linux distributions and desktop environments are in the first support matrix?
8. Should the local runtime run only while SIDON is open initially, or offer an explicitly enabled background service?
9. What is the minimum supported hardware profile for the desktop shell, local runtime, and optional local inference?
10. What is the local IPC mechanism and how will runtime identity and authentication work?

## Data and synchronization questions
11. Which records and artifacts are eligible for remote backup or synchronization?
12. What is the conflict-resolution policy for edits made on multiple devices?
13. What retention, export, deletion, and backup guarantees are required?
14. What financial data sources and accounting integrations are needed for the first pilot, and what reconciliation controls are required?

## Engineering and evaluation questions
15. Which first vertical slice will be built: research → boardroom → validation, or task/runtime foundation followed by that slice?
16. Which integrations are essential for the first pilot venture?
17. What measurable acceptance criteria define a successful agent run and workflow?
18. Which orchestration, persistence, and model-serving candidates pass the technical spike?
19. What evaluation metrics should determine whether a learning resource or new skill measurably improves SIDON?

## Commercial and future OS questions
20. Is SIDON strictly internal infrastructure initially, with commercialization deferred?
21. What is the long-term approach to shared-service pricing and portfolio cost allocation?
22. What capabilities would justify evolving from desktop app to a SIDON Linux distribution?

See [ADR 0006](../../docs/decisions/0006-scope-autonomy-deployment-linux.md) for deployment and autonomy decisions, and [ADR 0008](../../docs/decisions/0008-independent-ventures-and-financial-intelligence.md) for the venture and financial model.
