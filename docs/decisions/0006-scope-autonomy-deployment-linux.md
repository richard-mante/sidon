# ADR 0006 — Product Scope, Autonomy, Deployment, and Desktop Target

- **Status:** Accepted
- **Date:** 2026-12-03
- **Decision owners:** SIDON project owner
- **Context:** The initial architecture requires clear product scope, autonomy boundaries, deployment posture, and desktop platform target before implementation planning can be finalized.

## Decisions

### 1. Product scope: multi-venture portfolio
SIDON will initially operate as a portfolio factory managing multiple independent ventures through one installation and organizational control plane.

Each venture must have isolated projects, artifacts, knowledge, memory, integrations, credentials, budgets, agent runs, and operational records. Shared factory infrastructure and explicitly approved reusable knowledge may serve multiple ventures. Cross-venture access is denied by default.

This is not initially a public SaaS platform where arbitrary external customers create their own factories. External multi-tenant commercialization may be considered later without compromising the internal portfolio architecture.

### 2. Autonomy: controlled autonomy
Agents may research, plan, analyze, create drafts, execute bounded tasks, run tests, and coordinate approved workflows autonomously within assigned permissions and budgets.

Human approval is required for consequential actions, including:
- Spending money, purchases, subscriptions, or financial transfers.
- Sending external communications or making commitments on behalf of a venture.
- Publishing public content or launching campaigns.
- Production deployments and production data mutations.
- Changing credentials, access policies, or security controls.
- Promoting models, skills, or shared knowledge into trusted production use where policy requires review.

The policy engine—not the model—enforces permissions. Every approval and consequential action is auditable. Users can pause, cancel, or revoke access.

### 3. Deployment: hybrid
SIDON is local-first in ownership of the desktop workspace and local data, while supporting optional remote model providers and remote workers.

The local runtime must support offline-capable tasks, durable queues, local storage, and local inference when a suitable model is installed. Cloud execution is used when explicitly enabled and permitted by data policy, hardware needs, or quality/cost trade-offs.

The app must clearly disclose when information or tasks leave the device. Remote execution must not bypass local policy or venture isolation.

### 4. Desktop target: Linux first
Linux is the first supported and tested desktop target. Windows and macOS are subsequent portability targets. The core domain, workflow contracts, and agent interfaces must remain platform-independent.

The leading desktop shell candidate is Tauri 2, subject to a technical spike and accepted technology ADR. This decision does not mean SIDON will write its own kernel.

## Consequences
- The domain model must support multiple ventures from its first migration.
- Venture scoping and access checks are foundational, not later add-ons.
- The policy engine and approval inbox are required in the first usable release.
- Hybrid model routing must respect local/remote data policies.
- Linux packaging, native integration, and recovery are first-release engineering concerns.
- Windows and macOS compatibility must be preserved architecturally but need not block the Linux-first release.

## Revisit triggers
Revisit if SIDON becomes a public multi-customer platform, if local hardware proves insufficient for the first workflows, if legal/privacy requirements change, or if Linux-first delivery materially blocks intended users.
