# SIDON Desktop-First Architecture

**Status:** Proposed architecture direction  
**Target:** Desktop application first; future operating-environment evolution  
**Initial desktop framework candidate:** Tauri 2 (not yet accepted)

## Product direction

SIDON is a desktop-native agent operations platform, not a website placed inside a desktop window. The desktop application is the founder's command centre and local control surface. Core business logic, agent contracts, workflow definitions, data models and policy enforcement remain portable so they can later run as background services, remote workers or components of a dedicated operating environment.

The initial edition is private and software-first. SIDON manages agents and software systems, not human employees or physical businesses.

## Architectural principles

1. **Local-first capability:** the app must open and remain useful without an internet connection for local data, workspace inspection, drafting, local inference where hardware permits and queued work.
2. **Cloud-optional execution:** remote models and hosted workers can extend capability, but should not be mandatory for every core interaction.
3. **Portable core:** domain logic must not depend on a desktop window, browser APIs or a particular operating system.
4. **Explicit native boundary:** filesystem, process, device, networking and OS operations pass through a narrow native capability layer.
5. **Secure by default:** agents do not receive unrestricted shell, filesystem, network or credential access.
6. **Durable work:** tasks and workflows survive app restarts, crashes, sleep and temporary network loss.
7. **Upgradeable:** app, local runtime, database schema, agent definitions, skills and models have independent versioning and migration policies.
8. **Observable:** the owner can inspect what is running, which model was used, what tools were called, what data was accessed and what it cost.

## Logical architecture

### A. Desktop experience
- SIDON command centre and organization/venture workspaces.
- Project, agent, task, workflow and artifact views.
- Research, approvals, notifications and system status.
- Settings for models, integrations, budgets, privacy, sync and runtime.
- Native menus, tray/background mode, global shortcuts and OS notifications where permitted.

### B. Native desktop host

A small native host owns operating-system integration:
- Application lifecycle and single-instance behavior.
- Secure IPC between UI and privileged operations.
- Window, menu, tray, notification, deep-link and updater integration.
- Secure storage/keychain access and approved filesystem access.
- Startup and background-service registration only with explicit owner consent.
- Launch and supervise approved local runtime processes.

### C. SIDON Core

A portable domain layer containing:
- Organization, venture and project management.
- Agent definitions and agent-run contracts.
- Task and workflow state machines.
- Policy and approval decisions.
- Tool and integration registry.
- Artifact and evidence provenance.
- Budget and usage accounting.
- Memory, skill and evaluation contracts.
- Evolution proposals and release metadata.

The core exposes typed interfaces and events. It does not import UI components or directly call desktop APIs.

### D. Local Runtime

A separately supervised local service/process for:
- Workflow execution and scheduling.
- Agent harness and model gateway.
- Tool execution broker.
- Event intake and local event bus.
- Local memory retrieval and indexing.
- Model-serving adapters.
- Durable job queue and recovery.

The runtime should be independently restartable and health-checked. Do not put long-running agent work inside the UI process.

### E. Local data plane

Initial local persistence candidates:
- SQLite for single-owner desktop metadata and durable local task state.
- Filesystem/object store for artifacts, datasets, logs and model assets.
- Optional vector index for semantic retrieval, introduced only after evaluating local search requirements.
- OS secure storage for encryption keys and credentials.

Use migrations, backups, integrity checks and explicit retention controls. Do not store secrets in ordinary SQLite fields or logs without an appropriate encryption design.

### Local development infrastructure

The desktop shell, Rust native host and Node.js/TypeScript runtime run natively on the Linux host. Docker Compose is optional and is reserved for supporting development dependencies; it is not required to launch SIDON or use its local SQLite database. The repository currently provides an optional PostgreSQL profile for server-database experiments only. It is not connected to the runtime and does not replace SQLite. Add Redis, workflow engines, object storage, observability services or model servers only when an implemented feature has a concrete requirement. See [Local Development Infrastructure](local-development-infrastructure.md) and [ADR 0011](../decisions/0011-local-development-infrastructure.md).

### F. Remote services (optional)
- Remote model providers and hosted model inference.
- Remote worker pools for workloads unsuitable for the owner's device.
- Synchronization and backup service.
- Shared integrations and event receivers for webhooks that cannot reach a local machine.
- Future multi-user and tenant services, only after SaaS readiness gates.

Remote services must use the same domain contracts and policy checks as local execution.

## Runtime topology

The UI communicates with the native host through a narrow IPC API. The native host communicates with the local runtime through authenticated local IPC (for example, a local socket or another OS-appropriate transport). The runtime owns workflow execution and persistence. The runtime calls model adapters and tool brokers under explicit policy. Remote calls are optional and recorded.

Do not expose an unauthenticated localhost HTTP control API. If HTTP is used internally, bind narrowly, authenticate requests, validate origins and prevent browser-based cross-origin access.

## Agent execution and isolation

Agent runs execute as bounded jobs, not arbitrary processes with the owner's full account privileges. Use a tool broker with per-agent allowlists and scoped credentials. Code execution, package installation, shell access and filesystem writes require isolated workspaces and stronger controls. Evaluate OS-native sandboxing and container options per platform; do not assume Docker is installed on every desktop.

## Offline behavior

- Read and edit locally available projects and artifacts.
- Queue eligible tasks and external actions.
- Run local models if an installed model fits hardware and policy.
- Mark remote-only capabilities as unavailable rather than silently failing.
- Sync queued records idempotently when connectivity returns.
- Resolve sync conflicts explicitly; never silently overwrite user-authored work.
- Do not replay irreversible external actions without checking idempotency and current state.

## Updates and compatibility

Separate release channels for desktop shell, local runtime, agent/skill packages and model assets. Verify update signatures, maintain rollback strategy, migrate databases transactionally and back up before destructive migrations. A failed runtime update must not corrupt the owner's workspace.

## First implementation slice

1. Tauri shell opens a polished desktop workspace.
2. Native host starts and supervises a local SIDON runtime.
3. Runtime exposes health and version information over authenticated IPC.
4. SQLite persists organization, venture, task, run and artifact metadata.
5. Owner can create a task, run one bounded local agent, inspect its trace, stop it and resume/retry after restart.
6. Permission-gated approval action is recorded in an audit log.
7. App remains usable offline and clearly indicates unavailable remote capabilities.

## Explicit non-goals for the first desktop release

- Building a Linux distribution or custom kernel.
- Running arbitrary agents with unrestricted machine access.
- Installing models or downloading multi-gigabyte assets without explicit owner action.
- Silent background execution, telemetry or data upload.
- Full multi-device collaboration before local durability and recovery are proven.

## Accepted product constraints

Product scope and workforce boundaries are defined by [ADR 0009](../decisions/0009-founder-first-software-first-agent-only.md). Controlled autonomy, hybrid deployment and Linux-first desktop direction are recorded in [ADR 0006](../decisions/0006-scope-autonomy-deployment-linux.md). Multi-venture boundaries are recorded in [ADR 0008](../decisions/0008-independent-ventures-and-financial-intelligence.md).
