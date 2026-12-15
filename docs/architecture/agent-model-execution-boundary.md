# Agent model execution: host boundary and implementation plan

**Status:** Architecture decision for the next implementation milestone  
**Date:** 2026-12-15  
**Scope:** Linux desktop runtime first; single-agent execution; local Ollama by default; NVIDIA hosted inference only when explicitly configured and approved.

## Why this decision is needed

The lease-managed worker loop is now merged, but it is an execution framework rather than a running model-backed agent. The current code has several distinct trust boundaries that must be connected deliberately. Treating a JavaScript callback as though it were injected from the Rust host would conceal an actual process boundary.

## Verified implementation state

- The Rust Tauri host launches the Node runtime as a child process. Runtime launch capabilities are transferred through dedicated inherited file descriptors.
- The runtime starts its local authenticated socket server and returns from `startRuntimeServer`. It does not currently start the agent worker loop.
- `startAgentRunWorker` and `runNextAgentRun` are internal functions in the Node runtime process. Their executor is a JavaScript function in that same process; Rust cannot directly inject a function across the process boundary.
- `generateModelResponse` already supports local Ollama and NVIDIA NIM. Ollama uses the local loopback endpoint. NVIDIA inference requires an API key supplied by trusted host code.
- On Linux, the native host already reads/writes the NVIDIA key through the Secret Service using `secret-tool`. Conversation commands retrieve that key in Rust and include it in the authenticated runtime request; it is not returned to the renderer.
- Model-hub contracts already describe provider connections, model records, model profiles and task assignments. The runtime does not yet have a durable model-hub store/migration or an agent-profile reference to a selected model profile.
- Agent capability profiles currently declare mission, responsibilities, skills, knowledge/procedure references, tool references and permission grants, but not an execution model.
- The native repository-root registry owns canonical filesystem paths. The runtime broker can read or inventory a root only when the exact root ID and version are provided. There is not yet a worker-facing operation for discovering the safe root metadata for an authorized project.
- Tool adapters expose input schemas internally, but the public registry listing contains only tool reference, version and idempotency. The policy action request also requires trusted action class, action type, risk, environment, estimated cost and policy version; these values must not be invented by a model response.
- The worker's verification handoff currently accepts bounded evidence-reference strings. A model-backed executor must not be allowed to manufacture references that appear to prove tool execution.

## Decisions

### 1. Keep the model executor inside the trusted runtime process

The runtime process will own the queue loop, model planning, tool-call parsing and governed invocation callback. The Rust host remains the authority for native secrets, filesystem roots, process lifecycle and OS integrations.

Do not attempt to serialize a JavaScript callback or expose worker start/stop as renderer RPC.

### 2. Make local Ollama the default execution provider

The default agent execution route must be local Ollama and must not silently fall back to a hosted provider. A missing local daemon/model should produce a clear unavailable state and leave the run safely interrupted or queued according to an explicit retry policy.

NVIDIA NIM may be supported as an explicit hosted option only when:
- the founder has configured a valid NVIDIA key in the native Secret Service;
- the selected model is explicitly classified as an allowed free endpoint/model for this product policy;
- the founder has approved sending the relevant task context to NVIDIA; and
- the credential is obtained through a native-host-controlled channel, never renderer state or agent-generated content.

No paid inference fallback is permitted. Provider/model eligibility must be validated from trusted configuration, not a model's own claims.

### 3. Persist model selection as governed configuration

Implement durable model profiles and task routing before enabling autonomous execution. An agent run must resolve one immutable model selection for its run, including provider, model ID, model profile version, data policy, access class and generation limits. Store a reference/snapshot in the run's execution context so a later settings change cannot silently change an in-flight run.

The selected model must satisfy the task capability and data-policy requirements. Reject unknown, paid, subscription, trial or otherwise disallowed access classes for autonomous execution unless a future founder-approved policy explicitly permits them.

### 4. Use a native credential broker for hosted inference

Do not pass the NVIDIA key through renderer commands, environment variables, command-line arguments, logs, durable run records or model prompts.

The preferred design is a second private native-to-runtime broker, modeled on the repository broker's process authentication and fresh capability. It should accept a fixed, bounded inference request, resolve the selected provider/model against native-approved configuration, obtain the key from Secret Service, enforce HTTPS and endpoint allowlisting, and return only the bounded model response. The runtime should never receive the raw API key.

Local Ollama inference can remain a direct runtime-to-loopback call, with the endpoint fixed to the local host unless a separate, explicit remote-local-endpoint policy is approved.

### 5. Discover repository roots through a scoped broker operation

Add a fixed `repository.roots.list` broker operation that:
- is authenticated to the exact runtime child PID and effective UID;
- asks the runtime to authorize the current agent run, lease, assignment and exact organization/venture/project scope;
- returns only active opaque root IDs, versions and safe display metadata;
- returns no canonical absolute paths;
- is re-authorized after lookup and rechecks root versions before returning; and
- cannot be called by the renderer or an unleased worker.

The executor may then choose only among roots returned for its exact project scope. Each inventory/read still goes through its own governed tool authorization and durable receipt.

### 6. Let adapters, not model output, define tool policy metadata

Extend trusted adapter registration with a versioned, immutable policy descriptor for each tool: action type/class, risk, environment constraints, cost estimate rules and policy version. The model may propose a tool reference and schema-valid payload only.

Before invoking a tool, the runtime must:
1. confirm the tool is in both the registered agent profile and founder-approved assignment;
2. validate the payload against the adapter's strict schema without normalization;
3. obtain policy metadata from the registered adapter, never from the model;
4. generate invocation and authorization idempotency keys inside the runtime;
5. bind the call to the exact run, lease, operation and project scope; and
6. require approval whenever the policy engine says so.

Unknown tools, invalid payloads, unsupported model tool-calling capability and policy metadata gaps must fail closed.

### 7. Treat model output as untrusted input

Use a bounded structured response contract for planning and tool proposals. Validate every response with strict schemas, enforce maximum steps/tool calls/output bytes/deadlines, and treat repository contents and tool outputs as untrusted data rather than instructions.

The model cannot set its own permissions, approval IDs, costs, risk level, evidence status, provider, model, root IDs or lease credentials. Tool invocation must stop immediately when the run signal aborts or the lease is no longer valid.

### 8. Evidence must be linked to actual runtime records

A successful tool result should produce a runtime-owned evidence reference linked to its durable invocation receipt and output digest. The model may summarize those records but cannot create or rewrite them.

Verification handoff should accept only references resolved by the runtime evidence store and associated with the same run and assignment. Founder verification remains independent and mandatory; the agent never marks its own run completed.

## Implementation sequence

1. **Model configuration store:** add migrations and runtime operations for provider connections, model records/profiles and task assignments; enforce the local/free-only autonomous execution policy.
2. **Native provider broker:** implement bounded inference requests for explicitly approved hosted models without exposing API keys to the runtime or renderer. Keep Ollama local and default.
3. **Repository root discovery:** add scoped root-listing to the native repository broker and runtime authorization.
4. **Tool policy descriptors:** bind policy metadata and strict input schemas to registered adapters; expose only safe tool descriptions to the planner.
5. **Run evidence store:** persist runtime-owned evidence references tied to invocation receipts and output digests; validate verification handoff against them.
6. **Model-backed executor:** implement bounded plan/tool-call cycles, cancellation, deadlines, context limits and no-fallback provider resolution.
7. **Lifecycle wiring:** start exactly one worker after runtime initialization, stop it on shutdown, and recover leases/uncertain receipts before accepting new work.
8. **End-to-end verification:** test local Ollama execution, unavailable model behavior, approved and denied tool calls, repository root revocation, cancellation, lease expiry, uncertain receipts, hosted consent/key handling and independent founder verification.

## Release gate

Do not describe SIDON agents as autonomously operational until the complete path works:

`approved assignment → queued run → model selection → bounded plan → governed tool authorization → native broker operation → durable evidence → independent founder verification`

Until then, the merged worker loop is infrastructure only. No model-backed executor or automatic worker startup is claimed by this decision document.
