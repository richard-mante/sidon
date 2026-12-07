# SIDON Model Hub Architecture

**Status:** Accepted product direction; implementation is phased  
**Decision:** [ADR 0018](../decisions/0018-provider-neutral-model-hub.md)

## Purpose

The Model Hub is SIDON's provider-neutral inference foundation. It lets the founder connect local models, hosted model APIs and compatible inference servers, then assign appropriate models to conversations, departments, agents and specialized intelligence tasks without coupling those systems to a vendor.

It is a runtime capability—not a settings page that stores API keys and not a model picker implemented only in the renderer.

## Provider classes

| Class | Initial integration | Connection behavior |
|---|---|---|
| Local runtime | Ollama | Detect daemon, list installed models, pull models, inspect model metadata, stream generation |
| Hosted model platform | NVIDIA NIM / API Catalog | Connect with NVIDIA credentials, discover/curate hosted endpoints, test inference, track endpoint status and quotas |
| Compatible server | OpenAI-compatible | Configure endpoint, auth and optional headers; discover models when supported; support LM Studio and vLLM |
| Native cloud APIs | OpenAI, Anthropic, Google Gemini | Provider-specific authentication, request/response mapping, streaming and capability support |

Ollama Cloud is not the same connection as a local Ollama daemon. SIDON must label local and hosted routes separately.

## Core domain records

### Provider connection

- Stable ID and provider type.
- User-facing name and connection class (local, hosted, gateway).
- Endpoint/base URL where applicable.
- Credential reference (never raw credential value).
- Connection status, last tested time and sanitized diagnostic.
- Enabled state and data-policy classification.

### Model record

- Stable SIDON model ID plus exact provider model ID.
- Provider connection/provider family and publisher.
- Display name, description and source URL.
- Model family/version and release metadata where known.
- Task capabilities and modality input/output declarations.
- Tool calling, streaming, structured output and reasoning support, each represented as supported / unsupported / unknown.
- Context and output limits with source and confidence.
- Deployment modes: hosted endpoint, downloadable/local, or both.
- Access class: free endpoint, paid API, subscription, local-only, trial, unknown.
- Pricing/quota metadata with units, source and last verified timestamp.
- Availability state and discovery provenance.

Unknown is a first-class value. Never infer support from a model's name or publisher.

### Model profile

A model profile binds a model to generation parameters, safety limits, timeout, concurrency, context budget and supported task classes. Profiles are versioned and may be referenced by departments and agents. Secrets and user-specific connection settings are not copied into a profile.

### Task assignment

Assignments bind a task class (for example, general conversation, reasoning/planning, code generation, embeddings, reranking and transcription) to an approved model profile. Overrides can be scoped to organization, venture, department, agent or conversation, with explicit inheritance and visibility.

## Conversation persistence foundation

The runtime conversation foundation stores venture-scoped conversations and append-only message history in SQLite. Conversation targets distinguish SIDON Central, a venture, a department or an agent, but every conversation currently requires an explicit organization and venture scope. This prevents a conversation target label from granting access outside an existing venture membership. Portfolio-wide Central conversations require a separate organization-scope authorization design and are not enabled yet.

The native host exposes conversation create/list/get and message create/list commands. The runtime derives the author and user role from the authenticated principal; renderer payloads cannot impersonate assistant/agent/system messages. Message writes are idempotent, and inaccessible conversations are concealed as not found. Message history is append-only at the database layer.

The provider-neutral runtime gateway supports local Ollama and hosted NVIDIA NIM conversation replies, plus scoped NVIDIA retrieval operations for text embeddings and passage reranking. The Ollama adapter calls only the loopback API; the NVIDIA adapter uses the official chat-completions endpoint and is restricted to seven standard chat models plus three verified multimodal chat models (text input only in the current adapter). NVIDIA requests require an explicit per-message cloud-consent acknowledgement. The native host retrieves the key from Linux Secret Service and passes it to the local runtime for one request; the key is not returned to the renderer, persisted, logged or included in model prompts. Both chat adapters are non-streaming, cap context to 32,000 characters and request at most 1,024 output tokens. Retrieval adapters return validated vectors/rankings but do not yet persist embeddings or connect them to Knowledge Universe's index. They do not yet call tools or route departments. Assistant/agent/system message insertion must remain behind trusted runtime services, never a renderer-controlled role field.

## Internal inference contract

Current implementation status:
- **Ollama chat:** local non-streaming inference is connected to persisted conversations through the runtime gateway. The selected model must already be installed; no pull is attempted automatically.
- **NVIDIA NIM:** Linux Secret Service key storage, a one-token connection probe and non-streaming chat inference is connected for seven standard chat-completions model IDs plus three verified multimodal chat models (text-only requests). Every hosted message requires explicit cloud consent; the key is fetched by the native host and passed ephemerally to the runtime adapter. Six specialist adapters are integrated: two text-embedding models (query and passage modes), one passage-reranking model, and three multimodal chat models available for text chat. Image payloads are not yet passed through the chat adapter. Their runtime operations are venture-scoped and require founder authorization plus explicit cloud consent. Four additional specialist API IDs are verified but their task-specific adapters are not implemented; sixteen specialist operations still need endpoint verification and four entries remain catalogue-only. The document parser is classified as self-hosted NIM rather than a hosted free endpoint.
- **Other hosted providers:** OpenAI, Anthropic, Gemini and generic OpenAI-compatible inference are not connected to conversation inference.
- **Streaming:** not implemented yet. The native IPC response currently completes as a single response, so token streaming requires a deliberate event/stream transport design rather than simulated incremental text.

The provider adapter boundary should support:
- Model listing/metadata discovery where provider supports it.
- Connection test and capability probe.
- Non-streaming and streaming generation.
- Tool/function calls with provider-neutral normalized structures while preserving provider-specific raw details in secure traces where permitted.
- Structured outputs / JSON schema when supported.
- Image and other multimodal inputs only when supported.
- Embeddings and reranking as distinct operations, not pretend chat completions.
- Cancellation, deadlines, retry classification and bounded timeouts.
- Usage metadata, request IDs and sanitized provider errors.

Adapters must declare capabilities. Unsupported operations fail explicitly; do not emulate tool calling or multimodality invisibly.

## Routing

Routing is a policy-constrained decision, not a model-controlled action.

Inputs:
- Required task capabilities and modality.
- Explicit founder selection/override.
- Organization/venture data policy and privacy boundary.
- Approved provider connections and model profiles.
- Availability, rate/quota state, cost ceiling and deadline.
- Measured task-specific evaluation data.

Outputs:
- Exact selected provider and model.
- Human-readable selection reason.
- Any fallback candidates and the conditions under which they may be used.
- A durable inference record with usage and outcome.

The default must be predictable. A request pinned to a specific model must not silently switch. Fallback across local/cloud, free/paid or different data-retention boundaries requires explicit founder policy and visible disclosure.

## Credential and network boundary

The renderer never reads back stored credentials. When the founder adds or replaces a provider key, the UI may hold that one-time input briefly and sends it directly to a native-host command; it clears the input after successful storage. The native host stores and retrieves the secret through the OS credential store. For a hosted NVIDIA inference request, the native host retrieves the key and passes it in memory to the authenticated local runtime for that single request; the runtime adapter uses it only in the HTTP Authorization header. The key is never persisted, logged, placed in the prompt or returned to renderer JavaScript.

Provider endpoints are outbound network destinations and must be validated. Local endpoint configuration is still untrusted input: protect against SSRF, unsafe redirects, DNS rebinding where relevant, unexpected schemes and access to privileged local services. Remote LAN endpoints require explicit user intent. No provider API key is exposed to agents as ordinary prompt context or to renderer JavaScript.

## Model catalogue and recommendations

The catalogue is split into:
1. Discovered models from connected providers.
2. Curated models with verified metadata and use-case notes.
3. User-defined custom model entries for providers that cannot enumerate models.

Each model page explains what the model is good at, what it is not intended for, supported modalities, tool use, context, speed/cost/privacy trade-offs, access class, setup requirements and the date/source of verification.

NVIDIA's official API Catalog is the source of truth for its free endpoint badge. The dated 37-entry snapshot and individual workload notes live in [NVIDIA Free Endpoint Catalogue](nvidia-free-endpoint-catalogue.md). SIDON includes all entries currently marked Free Endpoint, including partner-published models. Do not conflate:
- NVIDIA publisher with NVIDIA-hosted endpoint.
- Free development endpoint with unlimited usage.
- Downloadable model weights with hosted API access.
- A language model with specialist inference services.

The shared registry lives in @sidon/contracts and contains all 37 entries in the 2026-12-07 snapshot. Current readiness is: 7 chat-completions models with verified API identifiers; 6 specialist adapters integrated (three multimodal chat models, two embedding models and one reranker); 4 additional specialist API entries with verified identifiers but no SIDON adapter yet; 16 specialist entries awaiting endpoint verification; and 4 catalogue-only entries. These are mutually exclusive readiness states in the registry. The UI must show them distinctly and never imply all 37 are callable through one chat endpoint.

The curated NVIDIA catalogue should group entries by workload: general reasoning/chat, coding/agentic work, multimodal understanding, document parsing/OCR, embeddings, reranking, speech recognition, translation, safety/PII, image/video generation and specialist scientific/structured-data models. Each entry needs an individual use-case note grounded in its official model description and docs.


## Current NVIDIA inference coverage

The first hosted retrieval adapters are available through typed runtime operations:

| Model | Capability | SIDON use |
|---|---|---|
| Nemotron 3.5 Embed 1B | Text/document-image embeddings, 2048 dimensions | Lower-cost semantic indexing and query vectors |
| Nemotron 3.5 Embed 8B | Text/document-image embeddings, 4096 dimensions | Higher-capacity retrieval experiments |
| Nemotron 3.5 Rerank 8B | Query-to-passage relevance ranking | Reorder a bounded candidate set after vector retrieval |

The embedding adapters preserve the required `query` versus `passage` mode. Embedding and reranking calls require a founder-authorized native command, explicit cloud-data consent, a credential retrieved from the operating-system secret store, and runtime authorization for the selected venture. The key is not supplied by renderer code or placed in the JSON request body. There is no automatic cloud fallback.

The current adapter limits are intentionally conservative: at most 8 embedding inputs per request and 48 reranking passages. Vectors are checked against each model's native dimension and returned indexes are validated before the result is exposed.

These are inference adapters, not yet an end-to-end Knowledge Universe retrieval system. Embedding persistence, vector indexing, ingestion orchestration, retrieval evaluation and a complete local embedding/reranking path remain separate implementation work. Nemotron 3.5 Parse is catalogued as self-hosted NIM: its published `/v1/parse` route is a local service route, not a hosted free API endpoint.

## Usage, privacy and audit

Every inference record should identify the provider, exact model, connection, task class, scope, timestamps, request/response IDs, latency, usage tokens/units where supplied, estimated cost where calculable, fallback events and sanitized errors. Store prompt/response content only under explicit retention policy; traces must not accidentally retain secrets.

The NVIDIA connection check currently uses a one-token probe against the documented NVIDIA LLM chat-completions endpoint; it validates the key and one model's access, not every specialist model. The founder can inspect which model handled a request and where data was sent. Usage and quota views distinguish provider-reported facts from SIDON estimates.

## Delivery slices

1. Domain contracts and schema, secure credential references, provider health.
2. Ollama connection/discovery and local generation.
3. NVIDIA NIM connection and curated free-endpoint registry.
4. OpenAI-compatible adapter.
5. Native OpenAI, Anthropic and Gemini adapters.
6. Conversation integration and streaming.
7. Task routing, explicit fallback, usage records and evaluation.
