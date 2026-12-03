# ADR 0006 — Autonomy, Deployment, and Linux-First Desktop

- **Status:** Accepted
- **Date:** 2026-12-03
- **Decision owners:** SIDON project owner
- **Scope clarification:** Product scope is superseded and clarified by [ADR 0009](0009-founder-first-software-first-agent-only.md).

## Decisions

### 1. Autonomy: controlled autonomy
Agents may research, plan, analyze, draft, execute bounded tasks, run tests and coordinate approved workflows within assigned permissions and budgets.

Human approval is required for consequential actions, including:
- Spending money, purchases, subscriptions or financial transfers.
- Sending external communications or making commitments.
- Publishing public content or launching campaigns.
- Production deployments and production data mutations.
- Changing credentials, access policies or security controls.
- Promoting models, skills or shared knowledge into trusted production use where policy requires review.

The policy engine—not the model—enforces permissions. Every approval and consequential action is auditable. The owner can pause, cancel or revoke access.

### 2. Deployment: hybrid
SIDON is local-first in ownership of the desktop workspace and local data, while supporting optional remote model providers and remote workers.

The local runtime should support offline-capable tasks, durable queues, local storage and local inference when a suitable model is installed. Cloud execution is used only when explicitly enabled and permitted by data policy, hardware needs or quality/cost trade-offs.

The app must disclose when information or tasks leave the device. Remote execution must not bypass local policy or organization/venture isolation.

### 3. Desktop target: Linux first
Linux is the first supported and tested desktop target. Windows and macOS are subsequent portability targets. Core domain, workflow contracts and agent interfaces remain platform-independent.

Tauri 2 is the leading desktop-shell candidate, subject to a technical spike and accepted technology ADR. This does not mean SIDON will write its own kernel.

## Consequences

- Policy enforcement and approval inbox are required in the first usable release.
- Hybrid model routing must respect local/remote data policies.
- Linux packaging, native integration and recovery are first-release engineering concerns.
- Windows and macOS compatibility should be preserved architecturally but need not block Linux-first delivery.
- Initial product scope and venture boundaries follow ADR 0009 and ADR 0008 respectively.

## Revisit triggers

Revisit if local hardware proves insufficient, legal/privacy requirements change, or Linux-first delivery materially blocks intended use.
