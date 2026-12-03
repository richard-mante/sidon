# Open Architectural Questions

These questions materially affect the architecture. Do not silently assume answers.

## Product scope
1. Is the first SIDON deployment for managing the founder's own ventures, a portfolio of multiple independently operated ventures, or a platform that lets external customers create AI companies?
2. Will external users or organizations need isolated workspaces in the first release?

## Autonomy and governance
3. Should the initial mode be human-directed with approvals, highly autonomous with escalation, or maximum autonomy inside strict budgets and policies?
4. Which actions always require explicit human approval?
5. Who can approve strategy, spending, external communications, production changes, and model promotion?

## Deployment and models
6. Is the target local-first, cloud-first, or hybrid?
7. What hardware and budget are available for local inference and eventual fine-tuning?
8. Which data classes may be sent to external model providers?

## Product and engineering
9. What is the first complete vertical slice: research → boardroom → real-world validation, or a smaller foundation workflow first?
10. Which interfaces are essential for the first usable release?
11. Which integrations are required for the first slice?

## Evaluation and learning
12. What outcomes define success for research, validation, engineering, and operations?
13. What data can be retained for learning, for how long, and under what consent and privacy rules?
14. What evidence threshold is required before promoting a skill, memory entry, prompt, or model?

## Commercial model
15. Is SIDON internal infrastructure, a commercial SaaS product, or both over time?
16. How should venture budgets, shared costs, and per-task model costs be allocated?
