# SIDON: Future Operating Environment

**Status:** Long-term exploration, not a near-term implementation commitment.

## The ambition

The long-term ambition is for SIDON to evolve beyond a desktop application into an AI-native operating environment: a system where agents, workflows, local models, applications, files, devices, and human commands are coordinated through a coherent intelligence and policy layer.

This must be approached incrementally. A desktop application is not an operating system, and Tauri is an application toolkit—not a kernel or OS foundation.

## Evolution path

### Stage 1 — Desktop application
SIDON runs on an existing operating system and provides its own workspace, local runtime, data store, model connections, agent execution, and controlled native integrations.

### Stage 2 — Persistent local platform
The local runtime becomes a stable background service with lifecycle management, local APIs, secure identity, plugin/tool contracts, scheduling, event handling, and a user-controlled service manager.

### Stage 3 — Device and application orchestration
SIDON can coordinate approved applications, files, local services, developer tools, model runtimes, and connected devices through permissioned adapters. It must remain transparent and revocable.

### Stage 4 — SIDON environment distribution
Evaluate a dedicated Linux-based distribution or desktop environment with SIDON pre-integrated. Reuse mature Linux components rather than writing a kernel. Provide a conventional desktop fallback and recovery path.

### Stage 5 — Deeper OS integration
Only after a stable distribution exists should the project consider deeper integration: system service management, session shell, application lifecycle, policy enforcement, hardware-aware model scheduling, and system-level agent APIs.

## Design requirements to preserve from day one

- Portable domain core independent of the desktop shell.
- Stable local runtime protocol and versioned APIs.
- Signed, versioned plugins and tools with explicit permissions.
- Process supervision, health checks, logs, crash recovery, and resource limits.
- User-visible permission grants and revocation.
- Secure identity, secrets, filesystem, network, and process boundaries.
- Hardware capability detection and model resource scheduling.
- Reproducible builds, signed updates, recovery image, and rollback.
- Human control over automation, startup behavior, and system-wide actions.

## Critical warning

Do not let the future OS ambition distort the first release. First prove that SIDON can reliably operate as a desktop application with durable local workflows, safe agent execution, useful offline behavior, and a strong user experience. The future environment should emerge from a proven runtime, not from prematurely attempting to replace the operating system.
