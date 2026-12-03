# SIDON Implementation Plan

**Planning baseline:** 2026-12-03  
**Product direction:** multi-venture portfolio · controlled autonomy · hybrid execution · Linux-first desktop · Android-first mobile companion · voice-first interaction

This plan is organized around demonstrable capabilities and acceptance criteria, not merely a list of technologies. The first goal is a reliable desktop foundation that can execute one bounded agent workflow safely. Android and voice are additional interfaces to the same shared core, not separate agent platforms.

## Workstream 0 — Product definition and governance

### Deliverables
- Confirm first pilot venture and initial users.
- Define venture lifecycle states: candidate, researching, validating, approved, building, operating, paused, archived.
- Define action-risk classes and approval matrix.
- Define organization/venture roles and approver responsibilities.
- Set default budgets, concurrency, and resource limits.
- Define data classifications and remote-processing policy.

### Acceptance criteria
- Every action type has a policy classification.
- Every agent run has a venture scope, budget, and permission set.
- The system can explain why an action is allowed, blocked, or awaiting approval.

## Workstream 1 — Linux desktop shell

### Deliverables
- Tauri 2 proof of concept with React/TypeScript UI.
- Linux application packaging and installation/uninstallation path.
- Window lifecycle, menus, notifications, keyboard navigation, and accessibility baseline.
- Secure frontend-to-native command boundary.
- App settings, diagnostics, and version information.

### Acceptance criteria
- App launches and installs on the agreed Linux test distributions.
- UI cannot invoke native capabilities not explicitly granted.
- App remains responsive while agent jobs execute elsewhere.
- Logs and crash diagnostics are useful without leaking secrets.

## Workstream 2 — Local runtime and process supervision

### Deliverables
- Separately supervised SIDON runtime process.
- Authenticated local IPC protocol with version negotiation.
- Health checks, start/stop/restart, cancellation, and graceful shutdown.
- Durable task queue and workflow checkpoints.
- Runtime/app compatibility handshake.
- Structured logs and trace identifiers.

### Acceptance criteria
- Runtime can be restarted without losing committed task state.
- UI reconnects after runtime restart.
- Unauthorized local clients cannot issue runtime commands.
- Long-running tasks do not depend on the UI window remaining open.

## Workstream 3 — Multi-venture data foundation

### Core entities
Organization, venture, project, department, agent definition, agent run, task, workflow, artifact, evidence, decision, approval, integration, credential reference, budget, usage record, memory entry, skill, model profile, audit event.

### Deliverables
- SQLite schema and versioned migrations.
- Repository/service boundaries for domain operations.
- Venture-scoped query and authorization enforcement.
- Artifact metadata and content storage.
- Backup, restore, export, and integrity-check workflows.
- Encryption and key-management design for sensitive local data.

### Acceptance criteria
- A user can create and manage multiple ventures.
- Cross-venture reads and writes are denied by default and tested.
- Deleting or archiving a venture follows explicit retention and export policy.
- Database upgrades are recoverable and tested against backups.

## Workstream 4 — Policy, approvals, and audit

### Deliverables
- Policy decision point outside the model.
- Tool/action risk classification.
- Approval requests, approver identity, expiry, denial, and revocation.
- Budgets and quota enforcement.
- Append-only audit trail for consequential actions.
- Emergency pause and stop-all controls.

### Acceptance criteria
- An agent cannot elevate its own permissions.
- A denied or unapproved action cannot be executed by the tool broker.
- Approval is bound to a specific action payload and expires when that payload changes.
- Pause and cancellation stop eligible work and prevent new side effects.

## Workstream 5 — Agent harness and model gateway

### Deliverables
- Versioned agent definitions and structured task contracts.
- Context assembly with venture-scoped retrieval.
- Model gateway with local and remote adapters.
- Policy-aware model router and fallback behavior.
- Tool broker with allowlists and scoped credentials.
- Output validation, artifact persistence, traces, and usage accounting.
- Sandboxed execution for code and untrusted content.

### Acceptance criteria
- One agent can complete a bounded task and return a validated structured result.
- Every run records model, prompt, skill, context references, tool calls, duration, and usage.
- Remote calls are disabled when prohibited by data policy.
- Tool failures, timeouts, retries, and cancellation have explicit outcomes.

## Workstream 6 — Intelligence and local inference

### Deliverables
- Memory entry schema with provenance, scope, confidence, and lifecycle.
- Experience capture separated from approved organizational memory.
- Skill library with versioning and tests.
- Model registry and benchmark harness.
- Local model installation/availability checks and resource-aware routing.
- Learning proposals and human-reviewed promotion process.

### Acceptance criteria
- A previous verified decision can be retrieved within its authorized venture scope.
- Unverified run output cannot silently become trusted memory.
- Model or skill promotion requires benchmark results and policy approval.
- Users can inspect local model resource requirements before installation.

## Workstream 7 — Android companion and remote access

### Deliverables
- Shared conversation/task APIs used by desktop and Android.
- Secure Android device registration, session management, device revocation, and step-up authentication.
- Authenticated remote access gateway or explicitly configured relay.
- Push notification event outbox, Android push delivery, preference controls, and deep links.
- Mobile venture/task views, approval inbox, and workflow controls.
- Cached read-only mode and explicit queued-command handling.
- Portable API contracts so iOS can be evaluated later without changing SIDON Core.

### Acceptance criteria
- A task started on either client appears on the other with the same durable ID.
- Lost/revoked devices cannot continue issuing commands.
- Notifications reveal minimal sensitive information by default.
- Mobile commands use the same policy engine, audit trail, and venture authorization as desktop.

## Workstream 8 — Voice and conversational interface

### Deliverables
- Audio capture/playback abstraction and voice session lifecycle.
- Provider-neutral voice session gateway and short-lived client credentials.
- Push-to-talk on Android and desktop.
- Benchmark of realtime speech-to-speech, chained STT/agent/TTS, and local speech.
- Shared conversation state, transcript, interruption, and turn detection.
- Typed voice commands routed through the same policy-aware tool broker.
- Configurable voice persona, speech rate, retention, and privacy settings.
- Android audio focus, headset/Bluetooth routing, foreground-session behavior, and reconnect testing.

### Acceptance criteria
- Voice conversations can access the same authorized context as text.
- User can interrupt SIDON and recover the conversation naturally.
- Voice cannot bypass permissions, approval requirements, or venture isolation.
- Materially uncertain transcription is surfaced for correction before execution.
- Provider secrets never ship in client applications.
- Microphone and background behavior comply with Android permissions and foreground-service rules.

## Workstream 9 — First business workflow: opportunity research

### Deliverables
- Research brief and bounded research agent.
- Source capture and citation records.
- Competitor, customer problem, market, and alternative analysis templates.
- Evidence quality and assumption tracking.
- Opportunity dossier artifact and review interface.

### Acceptance criteria
- Material factual claims have source references or are explicitly marked as assumptions.
- The dossier identifies evidence gaps and confidence limitations.
- Research results are stored under the correct venture.

## Workstream 10 — Boardroom and validation

### Deliverables
- Independent reviewer assignments and blind initial assessments.
- Structured critique, rebuttal, evidence requests, and chair synthesis.
- Decision record and approval gate.
- Experiment planner, interview guide, survey and prototype-test records.
- Consent-aware participant data handling.
- Validation report based on actual observations and behavior.

### Acceptance criteria
- Reviewers cannot silently overwrite one another's assessments.
- Board outcomes preserve disagreement and evidence provenance.
- An opportunity cannot be marked validated solely by AI-generated consensus.

## Workstream 11 — Integrations and venture operations

### Deliverables
- Integration registry and credential references.
- Webhook receiver where reachable, event normalization, signature validation, and deduplication.
- GitHub integration for issues, pull requests, and CI events.
- Email/CRM/analytics integrations based on pilot needs.
- Customer feedback, support, operational and financial reporting.

### Acceptance criteria
- Every inbound event is authenticated, scoped, deduplicated, and traceable.
- External side effects are permission checked and auditable.
- Integration failures are visible and recoverable.

## Workstream 12 — Hybrid synchronization and remote workers

### Deliverables
- Explicitly opt-in encrypted backup/synchronization design.
- Outbox/inbox and idempotent event delivery.
- Conflict detection and user-visible resolution.
- Remote worker protocol using the same task, policy, and artifact contracts.
- Data residency and model-provider policy controls.

### Acceptance criteria
- Temporary disconnection does not corrupt local state.
- Reconnection does not duplicate external side effects.
- The user can see which data is synced and where processing occurs.
- Remote workers cannot bypass local venture isolation or approvals.

## Workstream 13 — Release engineering and supportability

### Deliverables
- Signed application updates and rollback.
- Runtime and schema compatibility checks.
- Backup before risky migrations.
- Crash recovery, diagnostics, and support bundle export.
- Linux release pipeline and reproducible build process.
- Security review and threat model.

### Acceptance criteria
- Failed update can be rolled back without losing user data.
- Upgrade paths are tested from the previous supported version.
- Diagnostic exports redact credentials and sensitive content by default.

## Recommended first vertical slice

Do not implement all departments before the foundation works. The first complete slice should be:

1. Launch SIDON desktop on Linux.
2. Create two separate ventures.
3. Create a task under one venture.
4. Run one bounded research agent using a permitted model.
5. Capture source references and a structured dossier.
6. Display its trace, model usage, and artifacts.
7. Request approval for a simulated consequential action.
8. Deny or approve it and record the decision.
9. Restart the app/runtime and verify task history remains intact.
10. Verify the second venture cannot access the first venture's private data.

This slice validates the hardest foundational requirements: desktop/runtime separation, durability, multi-venture isolation, agent execution, evidence, policy enforcement, and auditability.

## Definition of first usable release

SIDON is not ready merely because the UI looks complete. The first usable release must pass:
- Installation and upgrade on supported Linux distributions.
- Local data integrity and backup/restore tests.
- Venture isolation and permission tests.
- Runtime restart and workflow recovery tests.
- Agent output and evidence validation tests.
- Approval bypass and tool authorization tests.
- Offline capability and reconnect tests.
- Resource usage and performance tests on declared minimum hardware.
- Security review for local IPC, secrets, sandboxing, and update integrity.
