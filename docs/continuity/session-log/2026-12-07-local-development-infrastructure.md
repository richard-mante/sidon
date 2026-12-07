# 2026-12-07 — Local development infrastructure

## Objective

Record the founder-approved local development infrastructure direction and add an optional Docker Compose PostgreSQL profile without changing SIDON's active persistence architecture.

## Requirements and decisions

- Keep the Tauri desktop shell, Rust native host and Node.js/TypeScript runtime native on Zorin OS.
- Docker Compose is optional supporting infrastructure, not a prerequisite for launching SIDON.
- SQLite remains the active local application database.
- PostgreSQL is provisioned as an optional profile for explicit server-database experiments only; the runtime is not connected to it.
- Do not add Redis or other containers until a concrete implemented feature needs them.
- Keep service ports bound to loopback, use persistent named volumes and health checks, and keep local credentials out of version control.

## Repository changes

- Added root `compose.yaml` with an optional PostgreSQL 17 profile, loopback-only port binding, persistent volume and readiness health check.
- Added `docs/architecture/local-development-infrastructure.md` with Zorin OS setup, commands, database boundaries and safety guidance.
- Added ADR 0011 recording the native-app/optional-infrastructure decision.
- Updated the architecture and project entry points, package scripts, ignore rules, changelog and current-state handoff.

## Verification

- Repository files and existing architecture were inspected through GitHub.
- No Docker daemon, Compose service, Zorin OS shell, application build or test suite was run by the assistant in this session.
- Compose syntax and runtime behavior still require local verification on the founder's Zorin OS machine.

## Branch and PR

- Branch: `feat/local-compose-development-infrastructure`
- PR: to be created after the branch changes are committed.
- Merge status: not merged.
