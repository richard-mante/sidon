# SIDON Open Questions

This file tracks decisions that remain unresolved. Accepted product direction is recorded in ADR 0006, 0008, 0009 and 0010.

## First pilot and product definition

1. Which existing or new software venture should be SIDON's first real pilot?
2. What is the first complete workflow to automate end-to-end?
3. Which integrations are essential for that pilot?
4. What measurable acceptance criteria define a successful agent run and useful product outcome?

## Governance and operating limits

5. What are the default organization, venture, workflow and agent budgets?
6. Which external actions may be delegated within small limits, and which always require approval?
7. What are the founder's approval thresholds for one-off and recurring spending?
8. Which actions should be prohibited entirely in the first release?

## Desktop and runtime

9. Which Linux distributions and desktop environments are in the first support matrix?
10. Should the runtime run only while SIDON is open initially or as an explicitly enabled background service?
11. What is the minimum supported hardware profile for desktop, runtime and optional local inference?
12. Which IPC mechanism and runtime authentication design pass the security spike?

## Data, privacy and sync

13. Which records and artifacts may be backed up remotely?
14. What are the conflict-resolution, retention, export and deletion guarantees?
15. What are the default data-processing rules for local versus remote models?

## Engineering and evaluation

16. Which orchestration, persistence, model-serving and sandbox candidates pass technical spikes?
17. Which benchmark suite should be mandatory for agent, skill, model and architecture changes?
18. What numeric regression thresholds block promotion?
19. Which security-critical changes always require independent review?

## Future SaaS

20. Which deployment models would actual target customers require?
21. Which organization configuration capabilities are most important to external users?
22. What pricing and usage dimensions best reflect cost-to-serve and customer value?
23. Which legal jurisdictions, privacy obligations and support commitments must be met before a pilot?

## Future SIDON OS

24. What capabilities and operational maturity would justify a SIDON-integrated Linux distribution?

Do not resolve open questions by silently assuming defaults. Record accepted decisions in an ADR and update the affected specifications.
