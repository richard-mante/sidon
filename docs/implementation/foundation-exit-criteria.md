# SIDON Foundation Exit Criteria

This checklist defines when the private desktop/runtime foundation is sufficiently reliable to begin Phase 2 (Security and Governance). It deliberately separates automated green checks from end-to-end acceptance on the founder's Linux machine.

## 1. Automated engineering baseline

- [ ] `pnpm install --frozen-lockfile` completes from a clean dependency state.
- [ ] `pnpm typecheck` passes for every workspace package.
- [ ] `pnpm test` passes, with failures investigated rather than skipped or weakened.
- [ ] `pnpm --filter @sidon/desktop build` completes.
- [ ] `cargo check --manifest-path native/tauri/src-tauri/Cargo.toml` completes.
- [ ] CI executes actual install and verification steps; runner-allocation failures are not treated as passing CI.
- [ ] No uncommitted generated files, accidental environment files, or unrelated changes are included in a release candidate.

The founder reported all five local commands above passing on 2026-12-07, including 139 tests. The frozen-lockfile clean-install check and actual CI execution remain separately verifiable gates.

## 2. Native desktop and runtime acceptance

Run the native application using the documented development command, not browser-only UI mode.

- [ ] Tauri opens successfully on the supported Zorin OS environment.
- [ ] The desktop establishes its authenticated connection to the supervised local runtime.
- [ ] Runtime health is visible and reflects the actual runtime state.
- [ ] Founder bootstrap/sign-in and sign-out work without exposing credentials to the renderer.
- [ ] Workspace and venture selection changes the scope of reads and writes.
- [ ] A task can be created, listed, and reopened after a normal desktop restart.
- [ ] Runtime restart/reconnect is handled without duplicate task creation or stale UI state.
- [ ] A simulated runtime crash is recoverable and does not silently lose persisted records.
- [ ] Closing and reopening the desktop reconnects to the intended runtime lifecycle; the UI does not falsely imply background work is running when it is not.
- [ ] Errors are visible and recoverable; no success state is fabricated when a command fails.

## 3. Persistence and recovery

- [ ] SQLite schema changes are versioned and applied through an explicit migration mechanism.
- [ ] A fresh database can be initialized from the current schema.
- [ ] Existing databases upgrade without destructive recreation.
- [ ] Interrupted writes and repeated requests preserve documented transaction/idempotency guarantees.
- [ ] Backup and restore behavior is documented and exercised before the database is considered irreplaceable.
- [ ] Runtime restart preserves tasks, operations, identities, memberships, approvals and audit/history records.
- [ ] Recovery failures are explicit; SIDON never silently resets or replaces user data.

## 4. Architecture and maintainability

- [ ] Desktop feature state, validation, commands and rendering are separated by feature ownership; the root application component is a composition boundary, not the home of every feature.
- [ ] Runtime server startup, IPC transport, command handlers, domain services and persistence are separated behind explicit module contracts.
- [ ] Shared UI primitives remain presentation-only and do not own product-domain data access.
- [ ] Runtime authorization remains authoritative; renderer navigation and visibility are never treated as security controls.
- [ ] Organization/venture scope is derived and enforced by trusted runtime context.
- [ ] Domain and runtime tests cover authorization boundaries, idempotency, concurrency and failure paths.
- [ ] Configuration, logging, diagnostics and error handling are consistent and do not leak secrets.
- [ ] Docker Compose remains optional for local development; SQLite remains the local default until a measured need changes that decision.

## 5. Security invariants before agent execution

- [ ] No arbitrary shell, filesystem, browser or generic tool execution is exposed to the renderer.
- [ ] No model or agent can perform side effects until identity, scope, policy, budget reservation, emergency stop, tool broker and audit are enforced in one trusted execution path.
- [ ] Approvals bind to the exact action, scope, policy version and payload digest.
- [ ] Self-approval and privilege escalation remain denied.
- [ ] Cross-venture access is denied by default and covered by tests.
- [ ] Secrets are not stored in plaintext application state or logs.

## 6. Phase transition rule

Phase 2 may begin when:

1. Automated engineering checks are consistently green.
2. Native desktop/runtime launch and reconnect are verified on the founder's Linux machine.
3. Task persistence and restart/crash recovery are demonstrated.
4. The architecture is sufficiently modular to add security controls without concentrating new behavior in monolithic files.
5. The security invariants above remain covered by automated tests.

A checklist item may be deferred only with an explicit recorded reason, risk assessment and owner decision. A green compile alone does not constitute foundation completion.

## 7. Recommended implementation order

1. Extract desktop feature modules from the current application component, preserving existing behavior and routes.
2. Extract runtime transport, server composition, command handlers and persistence boundaries without changing protocol behavior.
3. Introduce/verify database migrations, backup/restore and startup recovery.
4. Consolidate configuration, structured diagnostics and error contracts.
5. Add end-to-end native acceptance coverage for launch, authentication, scoped task persistence and reconnect.
6. Close remaining baseline gaps, then start Phase 2: Security and Governance.
