# Project Continuity and AI Handoff

## Purpose

SIDON must be transferable between AI assistants, models, developers and work sessions without losing decisions or repeating discovery. No important project knowledge should exist only in a chat.

The Git repository is the canonical source of truth. Conversations are inputs to the project record, not the record itself.

## What gets documented

1. **Product truth:** vision, scope, principles, users and exclusions.
2. **Decisions:** accepted decisions and rationale, rejected options, open questions and revisit triggers.
3. **Specifications:** product behavior, architecture, security, workflows, interfaces and acceptance criteria.
4. **Execution state:** current phase, completed work, incomplete work, blockers, risks and next actions.
5. **Session history:** concise dated records of material discussions, decisions, changes and outcomes.
6. **Evidence:** tests actually run, results, benchmarks, references and known limitations.
7. **Repository state:** branch, PR, commit and whether changes are merged or pending.

## Canonical files

- [AI entry point](../../AI-START-HERE.md): mandatory reading order and project invariants.
- [Organization operating model](../product/organization-operating-model.md): canonical founder-confirmed product north star.
- [AI handoff contract](AI-HANDOFF.md): mandatory guide for new assistants and contributors.
- [Current state](current-state.md): authoritative snapshot of where work stands now.
- [Session logs](session-log/): chronological summaries of meaningful work sessions.
- [Decision records](../decisions/README.md): durable decisions and their status.
- [Changelog](../../CHANGELOG.md): meaningful repository changes.
- Product, architecture, security and implementation specs: detailed requirements and designs.

## Session update protocol

### At the start of a session

- Read AI-START-HERE.md and current-state.md.
- Read the latest session log and relevant decision/spec documents.
- Inspect Git status, current branch, latest commits and open PRs.
- Verify facts against the repository rather than assuming previous chat claims are current.

### During a session

- Capture new requirements and important discussion outcomes.
- Distinguish accepted decisions from proposals and open questions.
- If a decision changes, update its ADR and decision register.
- Keep implementation and documentation changes together.
- Record why a meaningful alternative was rejected; do not preserve every transient brainstorm as a binding requirement.

### At the end of a session

Update current-state.md and add or update a dated session log. Include:
- Session date and objective.
- Topics discussed and user-confirmed requirements.
- Decisions accepted, proposals and unresolved questions.
- Files added/changed and concise change summary.
- Branch, PR, commit and merge status.
- Tests/checks actually run and their results; explicitly say when not run.
- Blockers, risks and next exact action.

Update CHANGELOG.md when repository content materially changes.

The founder's standing instruction is to merge reviewed, safe and mergeable PRs to main by default. Do not wait for a separate merge request. Do not merge through a known correctness, security, data-loss or conflict blocker. Record merge status separately from test/build verification.

## How much of each chat to preserve

Do not dump every chat verbatim into project documentation. That creates noise, duplicates and contradictions. Instead:
- Preserve every material requirement, decision, rationale, constraint, unresolved question and action.
- Keep a concise chronological session log that links to canonical specifications or ADRs.
- Treat corrected statements as corrections; mark superseded information clearly.
- Keep exploratory ideas labeled as proposals until the founder accepts them.
- Preserve source links and evidence for research claims.
- Never copy secrets, access tokens, private keys or unnecessary personal information into logs.

If exact historical wording is needed, consult the original conversation when available. A session summary is not a verbatim transcript.

## Documentation quality gate

A task is not complete merely because code works. Its documentation must explain:
- What it does and why it exists.
- Inputs, outputs, state and lifecycle.
- Permissions, trust boundaries and failure behavior.
- Configuration and operational requirements.
- Tests and acceptance criteria.
- Known limitations and recovery steps.

A new AI should be able to continue from the repository without relying on the previous AI's hidden memory.
