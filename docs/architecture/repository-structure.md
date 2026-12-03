# Proposed SIDON Source Repository Structure

**Status:** Proposed layout; confirm during the initial technical spike.

SIDON should use a modular monorepo so desktop shell, runtime, shared contracts, and domain packages can evolve together without collapsing into one tightly coupled application.

```text
sidon/
├── apps/
│   ├── desktop/                 # Tauri 2 host + React desktop UI
│   ├── runtime/                 # Local workflow and agent runtime
│   └── docs/                    # Project and developer documentation site (optional)
├── packages/
│   ├── domain/                  # Venture, task, workflow, artifact, decision models
│   ├── contracts/               # Versioned IPC, events, tool and agent schemas
│   ├── policy/                  # Authorization, action classification, approvals
│   ├── agent-harness/           # Agent definitions, context, execution contracts
│   ├── model-gateway/           # Local/remote model adapters and routing
│   ├── workflow/                # Workflow definitions and durable execution ports
│   ├── storage/                 # Repository interfaces and persistence abstractions
│   ├── integrations/            # Provider-neutral integration contracts
│   ├── observability/           # Traces, logs, metrics, cost and audit interfaces
│   └── ui/                      # Shared UI primitives where useful
├── native/
│   └── tauri/                   # Rust host commands, capabilities, packaging
├── resources/
│   ├── agent-definitions/
│   ├── skills/
│   └── evaluation-suites/
├── migrations/
├── tests/
│   ├── architecture/
│   ├── security/
│   ├── isolation/
│   └── recovery/
├── docs/
├── planning/
├── scripts/
├── pnpm-workspace.yaml
├── turbo.json
└── README.md
```

## Dependency direction

- UI depends on versioned contracts and application-facing APIs, not database internals.
- Native host exposes a narrow, permission-scoped bridge; it does not contain business orchestration.
- Runtime depends on domain, contracts, policy, workflow, and adapter interfaces.
- Domain packages do not depend on Tauri, React, a specific model provider, or a specific database.
- Integrations implement declared ports and cannot bypass policy enforcement.
- Agent definitions and skills are versioned data/resources, not arbitrary executable code with ambient privileges.

## Runtime implementation options

The desktop native host is Rust-based under Tauri. The separately supervised runtime could be implemented in TypeScript initially to reuse the model and agent ecosystem, or in Rust if resource control and packaging prove more important. Keep the IPC contract language-neutral so this can be changed without redesigning the product.

Do not force every package into one language. Choose based on clear boundaries and measured operational needs.

## Initial repository rules
- TypeScript strict mode for TypeScript packages.
- Explicit package exports; avoid hidden cross-package imports.
- Schema validation at process and trust boundaries.
- Versioned IPC and event contracts.
- Unit tests for domain and policy logic.
- Integration tests for persistence, runtime recovery, and tool execution.
- Architecture tests to prevent forbidden dependency directions.
- No secrets or private venture data in source control.
