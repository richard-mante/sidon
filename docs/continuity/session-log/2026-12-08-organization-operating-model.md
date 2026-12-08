# 2026-12-08 — SIDON organization operating model and AI handoff

## Founder-confirmed direction

SIDON is a private AI-operated organization workspace. The founder is CEO; SIDON is executive intelligence coordinating departments and specialized agents across multiple independent ventures. The primary interaction is a conversational executive interface. The organization performs research, feasibility, product discovery, use-case definition, engineering, QA, marketing, finance and operations.

The experience must be coherent and interactive, not disconnected modules or dummy agent cards. The founder can inspect an agent's actual conversation, assignment, knowledge, evidence, execution and deliverables. Knowledge Universe and Operations Universe connect to canonical records and events.

Two entry paths share one lifecycle:
- Founder idea/objective → feasibility and evidence → CEO decision → venture/workstream → delegated execution → QA/validation → reporting.
- Approved autonomous discovery → evidence-backed opportunity candidates → feasibility → CEO decision → same venture/workstream lifecycle.

Repository/folder onboarding is a core target: read-only end-to-end scan, architecture/code understanding with file/line provenance, safe tool discovery (Graphify is an example, not a required dependency), personas/use cases/backlog and delegated engineering work. Tool installation, scripts, network and file modification require separate policy/approval.

## Organization documentation merged

PR #118, [Document SIDON's organization operating model and AI handoff](https://github.com/richard-mante/sidon/pull/118), merged to main.
Merge commit: 7af410ae128f11391413753c5d19a962c4733d7e.
The canonical product model, mandatory AI handoff, updated entry points/current-state/roadmap/blueprint/README/changelog and dated session log are now on main.

## Runtime identity implementation merged

PR #117, "Give every SIDON model trusted organization and venture context", merged to main.
Merge commit: aed7c3033e817cf25a096d8e37f3937936983fc6.

Runtime injects SIDON identity, founder/CEO relationship, active organization/venture context, conversation target, capability boundaries and governance reminders into model context. Ollama and NVIDIA preserve the trusted system message when trimming history. Focused identity/scope tests were authored. No local tests, typecheck, desktop build, Rust check or visual review ran in this session; do not call it verified.

## Implementation reality

Preserve Tauri/React, authenticated runtime boundary, SQLite organization/venture scopes, persistent conversations and Ollama/NVIDIA inference, operation/task records, agent profile/skill registry, Knowledge ingestion/search/evidence graph, Jarvis particle presence and Base UI/Animate UI.

Not yet a functioning autonomous organization: executable agent harness, complete secure tool broker, durable multi-agent orchestration, department routing, repository scanning, safe tool installation, Knowledge retrieval in agent runs, event-derived Operations Universe, autonomous opportunity discovery and unified live agent workspaces remain incomplete or not connected.

## Next sequence

1. Establish truthful code/database/API/UI map and founder-machine verification baseline.
2. Reconcile canonical organization, department, agent, assignment, run, workflow and event relationships with existing records.
3. Deliver one real end-to-end governed assignment with tool execution, evidence, artifact, independent validation and executive report.
4. Connect scoped Knowledge retrieval to conversations and agent runs.
5. Deliver read-only repository onboarding, then safe tool discovery and a bounded delegated engineering task.
6. Deliver controlled opportunity discovery and feasibility.
7. Build the unified living organization UI from canonical records and runtime events.

## Standing founder instruction

Merge reviewed, safe, mergeable PRs to main by default. Do not wait for a separate merge request. Do not merge through a real correctness, security, data-loss or conflict blocker. Record merge status separately from verification.
