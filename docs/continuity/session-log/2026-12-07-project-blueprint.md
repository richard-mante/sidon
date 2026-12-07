# 2026-12-07 — Project-wide implementation blueprint

## Objective

Consolidate SIDON's project-wide implementation sequence before beginning another feature implementation.

## Founder-confirmed decisions

- First pilot: an existing venture. The exact venture/workflow remains open until the existing portfolio is inventoried.
- Runtime lifecycle: background-capable.
- Initial autonomy: approval-based controlled autonomy; low-risk work may run automatically within explicit grants, while consequential actions require founder approval.
- Desktop closing behavior: explicitly enabled background work may continue after the desktop window closes.

These decisions are recorded in ADR 0014 and the project-wide implementation blueprint.

## Planning outcomes

- Established a 13-phase project-wide plan from baseline verification through conditional SaaS readiness.
- Defined background runtime requirements, safe detach/reconnect behavior, durable approval waits and the distinction between window closure and explicit stop.
- Preserved the existing founder-first, software-first, agent-only, multi-venture isolation, Knowledge Universe and Operations Universe decisions.
- Set a dependency order: identity/scope and governance before side effects; durable runtime/workflows before broad agent execution; real pilot after foundational capabilities.
- Identified open decisions that remain open: exact pilot venture/workflow, numeric budgets, final service manager, start-on-login/reboot behavior, model/sandbox/index/notification choices.

## Files

- Added `planning/implementation/PROJECT-BLUEPRINT.md`.
- Added `docs/decisions/0014-background-runtime-and-controlled-autonomy.md`.
- Updated the implementation plan entry point and decision register.
- Updated README documentation links and CHANGELOG.

## Verification

Documentation-only planning change. No application code, build, typecheck, test suite, Docker service or Zorin OS command was run. Repository state and existing documents were inspected through GitHub.

## Branch and PR

- Branch: `docs/project-wide-implementation-blueprint`.
- PR: [#38 — Founder-approved project-wide implementation blueprint](https://github.com/richard-mante/sidon/pull/38), squash-merged as `cf57d48ee8663a738bbb0e4ce16999c0903eef1c`.
- Base commit: `4783999289181f4a65bb625c47c837851da91787`.
- Merge commit: `cf57d48ee8663a738bbb0e4ce16999c0903eef1c`.
