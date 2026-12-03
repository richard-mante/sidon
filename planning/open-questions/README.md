# Open Architectural Questions

Foundational product decisions are recorded in ADR 0006. This document tracks only questions that remain unresolved.

## Remaining product and governance questions
1. What is the initial venture portfolio and which venture should be the first pilot?
2. Which human roles can approve strategy, spending, external communications, production changes, and model promotion?
3. What are the default per-venture and per-workflow spending limits?
4. Which actions may run autonomously, which require review, and which are prohibited?

## Desktop and runtime questions
5. Which Linux distributions and desktop environments are in the first support matrix?
6. Should the local runtime run only while SIDON is open initially, or offer an explicitly enabled background service?
7. What is the minimum supported hardware profile for the desktop shell, local runtime, and optional local inference?
8. What is the local IPC mechanism and how will runtime identity and authentication work?

## Data and synchronization questions
9. Which records and artifacts are eligible for remote backup or synchronization?
10. What is the conflict-resolution policy for edits made on multiple devices?
11. What retention, export, deletion, and backup guarantees are required?

## Engineering and evaluation questions
12. Which first vertical slice will be built: research → boardroom → validation, or task/runtime foundation followed by that slice?
13. Which integrations are essential for the first pilot venture?
14. What measurable acceptance criteria define a successful agent run and workflow?
15. Which orchestration, persistence, and model-serving candidates pass the technical spike?

## Commercial and future OS questions
16. Is SIDON strictly internal infrastructure initially, with commercialization deferred?
17. What is the long-term approach to portfolio cost allocation?
18. What capabilities would justify evolving from desktop app to a SIDON Linux distribution?

See [ADR 0006](../../docs/decisions/0006-scope-autonomy-deployment-linux.md) for accepted foundational decisions.
