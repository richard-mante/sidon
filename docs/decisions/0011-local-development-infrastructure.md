# ADR 0011: Local Development Infrastructure with Docker Compose

- **Status:** Accepted
- **Date:** 2026-12-07
- **Decision owners:** Founder
- **Context:** SIDON is a Linux-first, local-first Tauri desktop application with a native Rust host, a separately supervised Node.js/TypeScript runtime and SQLite-backed local persistence. Development should be reproducible on Zorin OS without making the desktop application dependent on containers.
- **Options considered:**
  1. Run every component, including the desktop shell and runtime, inside containers.
  2. Install every supporting service directly on the host.
  3. Keep the desktop shell and local runtime native, and use Docker Compose selectively for supporting development services.
- **Decision:** Adopt option 3. Docker Compose is the standard optional orchestration mechanism for supporting local development dependencies. The Tauri shell, Rust host and Node.js/TypeScript runtime remain host-native. SQLite remains the active local application database. An optional PostgreSQL profile is provided for explicit server-database experiments; it is not connected to the current runtime. Do not add Redis or other services until an implemented feature requires them.
- **Rationale:** This preserves the local-first desktop architecture, keeps core development and offline use independent of Docker, and gives future server-style dependencies a reproducible lifecycle without prematurely introducing microservices.
- **Consequences:**
  - Docker Engine and the Compose plugin are optional for normal desktop development.
  - PostgreSQL is started explicitly with the `postgres` profile, binds to loopback, uses a persistent named volume and has a health check.
  - The committed Compose password is a disposable local-development default only; developers can override it in an ignored root `.env` file.
  - PostgreSQL must not replace or mirror SQLite until a separate ADR defines the requirement, data ownership, migration, offline and isolation behavior.
  - Redis, workflow engines, object storage, observability services and model servers are deferred until justified by concrete code.
  - The Docker socket is never exposed to the SIDON runtime. Future task sandboxes require a separate security design.
- **Revisit triggers:** A real workflow requires multi-process concurrent writes, remote workers, hosted execution, or another capability that SQLite cannot safely support; or measured development requirements justify an additional supporting service.
