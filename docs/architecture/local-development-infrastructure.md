# Local Development Infrastructure

**Status:** Accepted development convention; PostgreSQL remains optional and is not the active SIDON application database.

## Goals

- Keep the Linux desktop application and its local runtime native to the host.
- Use Docker Compose for supporting development services when a real workflow needs them.
- Make optional services reproducible, health-checked, persistent and bound to local interfaces.
- Keep the core desktop usable without Docker, containers or an internet connection.
- Avoid introducing infrastructure before an implemented component needs it.

## Current topology

| Component | Runs where | Current role |
|---|---|---|
| Tauri desktop shell | Zorin OS host | Native desktop experience |
| Rust native host | Zorin OS host | Desktop lifecycle and privileged boundary |
| Node.js/TypeScript runtime | Zorin OS host | Local runtime and authenticated IPC |
| SQLite | Local runtime / host filesystem | Active local persistence for tasks and domain records |
| PostgreSQL | Optional Docker Compose profile | Development and integration experiments only; not connected to the runtime |
| Redis, workflow engines, observability stack, model servers | Not provisioned yet | Add only when a concrete implementation requires them |

Docker is not a prerequisite for `pnpm run dev`, the Tauri shell, or the current SQLite-backed runtime.

## Zorin OS prerequisites

Install Docker Engine and the Docker Compose plugin using the official Docker instructions for the Ubuntu base compatible with the installed Zorin OS release. Verify the installation from a new terminal:

```bash
docker --version
docker compose version
docker info
```

Use Docker's documented non-root or rootless setup if desired. Membership in the `docker` group is effectively root-level access to the host; only grant it to trusted local users. Do not solve permission errors by making the Docker socket world-writable.

## Optional PostgreSQL profile

PostgreSQL is available for experiments that explicitly need a server database:

```bash
docker compose --profile postgres up -d postgres
docker compose ps
docker compose logs -f postgres
```

Connection details:

- Host: `127.0.0.1`
- Port: `54329`
- Database: `sidon_dev`
- User: `sidon`
- Password: `sidon-local-only` by default, for local development only

Override the development password by creating a local, untracked `.env` file in the repository root:

```dotenv
SIDON_POSTGRES_PASSWORD=replace-with-a-local-development-password
```

The Compose file publishes PostgreSQL only on loopback, persists data in the named `sidon-postgres-data` volume, and reports readiness through a health check. Do not reuse the default password outside a disposable local development environment.

Stop the service without deleting its data:

```bash
docker compose --profile postgres stop postgres
```

Remove the Compose containers and network while preserving the named volume:

```bash
docker compose down
```

**Destructive:** remove the database volume and all its data only when that is intentional:

```bash
docker compose down --volumes
```

## Database boundary

SQLite remains the active local application database. The optional PostgreSQL container is not wired into the runtime and does not replace, mirror or migrate the existing SQLite database.

Before connecting PostgreSQL to an application feature, record an architecture decision covering:

- The concrete multi-process, concurrency, remote-worker or hosted-service requirement.
- Which records belong in SQLite versus PostgreSQL.
- Repository/transaction boundaries and migration ownership.
- Offline behavior, synchronization and conflict handling.
- Backup, restore, encryption, retention and venture-isolation guarantees.
- How tests prove that authorization and scope checks are identical across adapters.

Do not introduce dual writes or silent database synchronization.

## Future services

Do not add Redis, a workflow engine, object storage, vector databases, observability containers or local model servers merely because they are common in other stacks. Add each service only when a SIDON module has a defined interface, operational owner, resource budget, health behavior, persistence policy and tests that require it.

The desktop shell and local runtime must not be containerized as a prerequisite for normal development. Do not mount the Docker socket into SIDON or grant the runtime privileged container access. Any future task-specific container sandbox is a separate security design and must be narrowly scoped, disposable and policy-controlled.

## Daily workflow

Start only the dependency you need:

```bash
# Optional PostgreSQL
docker compose --profile postgres up -d postgres

# Inspect services
docker compose ps

# Stop PostgreSQL but keep its data
docker compose --profile postgres stop postgres

# Remove containers/network, keep named volumes
docker compose down
```

If no feature currently requires PostgreSQL, do not start it. The native SIDON development workflow remains:

```bash
pnpm install
pnpm run dev
```
