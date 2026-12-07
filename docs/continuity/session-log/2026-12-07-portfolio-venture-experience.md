# 2026-12-07 — Portfolio and Venture Environment implementation

## Context

Following ADR 0017, implementation began with the first experience-led vertical slice: the Portfolio entry and Venture Environment overview. The goal is to replace the generic workspace-first flow with the founder's intended portfolio-to-venture navigation while using real runtime records.

## Implemented on this branch

- Root route now redirects to the Portfolio.
- Portfolio displays real accessible venture scopes and organization context.
- Selecting a venture refreshes its scoped records and enters the Venture Environment.
- Founder-only creation of a new venture uses the existing Tauri create_venture command and organization scope.
- Sidebar navigation is grouped into Portfolio, Venture and Governance.
- Venture overview displays actual registered operation, agent profile and persisted task counts.
- Venture overview shows recent real operations, proposed/other agent profile lifecycle states and persisted tasks.
- A natural-language request intake creates a durable scoped operation through the existing runtime. It does not claim to invoke an LLM or execute agents; the UI states that agent execution is not yet enabled.
- Venture creation uses only the structured values required by the existing runtime contract; no long wizard was added.

## Architectural boundaries preserved

- Venture cards are derived from authenticated accessible scopes.
- Venture creation is founder-only in the UI and remains protected by runtime authorization.
- Operation creation includes the selected organization and venture scope and an idempotency key.
- No fake per-venture financial metrics, live agent activity, knowledge graph or operations graph is shown.
- Existing tasks, operations, agents and governance pages remain available.

## Verification

- GitHub Actions on PR #62 failed before any job steps were allocated; it did not demonstrate a code/test failure.
- No local typecheck, test suite, desktop build or native visual verification was run in this environment.
- The current branch must receive a complete founder-machine verification pass before this experience phase is considered verified.

## Next

1. Finish review and merge the Venture Environment vertical slice.
2. Run one comprehensive local verification pass on the founder's Zorin OS after the first experience phase is complete.
3. Build the persistent conversational interface and connect it to governed operation intake and eventually the model/agent runtime.
4. Add department spaces and real Knowledge/Operations graph experiences only when their canonical records and query contracts are ready.
