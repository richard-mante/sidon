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

The provider-neutral runtime gateway supports local Ollama and hosted NVIDIA NIM conversations. NVIDIA chat includes seven standard chat-completion models and three verified multimodal chat models (currently text-only in the conversation composer; image/video input awaits attachment support). NVIDIA specialist adapters now also support Nemotron 3.5 Embed 1B/8B and Nemotron 3.5 Rerank 8B for knowledge retrieval tasks. Each hosted operation requires explicit cloud consent, founder authorization and an API key retrieved by the native host from Linux Secret Service; the key is passed ephemerally to the authenticated runtime and never returned to renderer code, persisted, logged or included in model prompts. Embedding and reranking operations use bounded input batches and provider-specific response validation. The chat adapters remain non-streaming, cap context to 32,000 characters and request at most 1,024 output tokens. No provider fallback is automatic. They do not yet call tools or route departments. Assistant/agent/system message insertion must remain behind trusted runtime services, never a renderer-controlled role field.

## Internal inference contract

Current implementation status:
- **Ollama chat:** local non-streaming inference is connected to persisted conversations through the runtime gateway. The selected model must already be installed; no pull is attempted automatically.
- **NVIDIA NIM:** Linux Secret Service key storage, a one-token connection probe and non-streaming chat inference are connected for seven verified chat-completions model IDs. Every hosted message requires explicit cloud consent; the key is fetched by the native host and passed ephemerally to the runtime adapter. Twelve specialist endpoint IDs are now verified and connected: three multimodal chat models, two embedding models, two rerankers, document parsing, PaliGemma vision, content safety and two Kumo structured-prediction models. Fourteen specialist operations still need endpoint verification and four entries remain catalogue-only.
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

The shared registry lives in @sidon/contracts and contains all 37 entries in the 2026-12-07 snapshot. Current readiness is: 7 chat models integrated; 15 specialist models integrated; 7 specialist APIs verified but not yet adapted; 4 specialist entries still awaiting endpoint verification; and 4 catalogue-only entries. The 15 specialist adapters cover three multimodal chat models, two embeddings, two rerankers, document parsing, PaliGemma vision, content safety, GLiNER2 PII detection, Ising Calibration 1.5, Background Noise Removal and two Kumo structured-prediction models. These readiness states are mutually exclusive. The UI must show them distinctly and never imply all 37 are callable through one chat endpoint.


### Verified endpoints awaiting SIDON adapters

Eight more specialist endpoints now have exact invocation metadata in the registry, but are deliberately not marked integrated:

| Model | Transport | What it is good for | Why it is not yet callable in SIDON |
|---|---|---|---|
| RFD4 Proteina | REST JSON | Protein, enzyme, binder and antibody design | Long-running biological design requests, annotated CIF inputs/outputs and domain-specific validation require a dedicated guarded workflow |
| Cosmos 3 Nano | REST JSON | Image/video generation and physical-world action workflows | Returns base64 media and has multiple model modes; requires an artifact store, media review and task-specific schemas |
| 3D Body Pose | gRPC | 3D skeleton and pose estimation from H.264 video | Requires a generated gRPC client and bounded video-file handling |
| Synthetic Video Detector | gRPC | Detecting likely AI-generated video | Requires gRPC transport and video handling; variable-frame-rate video is unsupported and compression affects accuracy |
| Active Speaker Detection | gRPC | Aligning visible speakers with audio/diarization | Requires video, audio and diarization inputs plus gRPC transport |
| Background Noise Removal | gRPC | Cleaning noisy speech before transcription | Requires 16-bit mono WAV processing and gRPC streaming/transactional modes |
| Studio Voice | gRPC | Enhancing low-quality speech recordings | Requires WAV handling, model-type selection and gRPC streaming |
| StreamPETR | REST binary/redirect | Temporal 3D object detection in driving scenes | Returns a temporary S3 ZIP redirect; needs safe redirect handling and artifact download/storage |

Four catalogue entries remain pending exact endpoint verification: Cosmos 3 Nano Reasoner, Ising Calibration 1 35B A3B, SparseDrive and BEVFormer. In particular, do not treat placeholder/example.com API references as callable endpoints.

The curated NVIDIA catalogue should group entries by workload: general reasoning/chat, coding/agentic work, multimodal understanding, document parsing/OCR, embeddings, reranking, speech recognition, translation, safety/PII, image/video generation and specialist scientific/structured-data models. Each entry needs an individual use-case note grounded in its official model description and docs.




### Background Noise Removal (BNR)

BNR is the first integrated NVCF gRPC specialist. SIDON accepts 16-bit PCM mono WAV at 16 kHz or 48 kHz, up to 35 MB and six minutes, converts it to 10 ms float32 audio frames, and streams those frames to NVIDIA's `nvidia.ai4m.bnr.v1.BNR/EnhanceAudio` service. The founder must explicitly approve cloud processing. Enhanced PCM16 WAV output is written to SIDON's managed `artifacts/nvidia-bnr` directory; the staged input file is removed after the request.

The gRPC client uses the NVCF function ID from the catalogue, TLS over HTTP/2, bounded audio frames and a six-minute deadline. It validates the WAV format, output sample count and finite samples before writing the artifact. This is a native/runtime capability foundation; the voice capture UI has not yet been wired to invoke it.

### Ising Calibration 1.5

Ising Calibration 1.5 is a task-specific vision-language model for quantum-computing calibration plots. SIDON sends one PNG/JPEG image and a focused analysis prompt to its hosted chat-completions endpoint, using conservative generation defaults and an explicit cloud-consent action. Its outputs can include experiment interpretation, fit-quality assessment and parameter extraction; they are not a substitute for expert validation.

SIDON currently supports inline images up to 180 kB. NVIDIA documents a separate NVCF asset-upload flow for larger images; SIDON does not yet implement that upload flow, so larger images are rejected rather than silently truncated or sent through an unsupported request path. NVIDIA can return HTTP 202 for asynchronous inference; SIDON polls the documented status endpoint with a two-minute overall deadline and bounded JSON responses.

### GLiNER2 PII detection

GLiNER2 PII is integrated through its dedicated NVIDIA hosted chat-completions contract, not the general SIDON assistant prompt. The caller must explicitly choose a non-empty subset of the model's 42 supported labels. The adapter validates returned character offsets against the submitted text and returns the detected spans and scores.

**Important:** this operation sends the original text to NVIDIA and therefore requires an explicit cloud-consent action. It is a detector only: it does not redact, guarantee detection, or replace deterministic privacy controls. Do not treat an empty result as proof that text contains no personal information. NVIDIA's model documentation reports multilingual training across seven languages and notes limitations in broader language/domain validation; evaluate it on SIDON's actual data before relying on it.

## Usage, privacy and audit

Every inference record should identify the provider, exact model, connection, task class, scope, timestamps, request/response IDs, latency, usage tokens/units where supplied, estimated cost where calculable, fallback events and sanitized errors. Store prompt/response content only under explicit retention policy; traces must not accidentally retain secrets.

The NVIDIA connection check currently uses a one-token probe against the documented NVIDIA LLM chat-completions endpoint; it validates the key and one model's access, not every specialist model. The founder can inspect which model handled a request and where data was sent. Usage and quota views distinguish provider-reported facts from SIDON estimates.

## Delivery slices

1. Domain contracts and schema, secure credential references, provider health.
2. Ollama connection/discovery and local generation.
3. NVIDIA NIM chat and task-specific adapters (embeddings, reranking, parsing, vision, safety, PII, scientific analysis, audio enhancement and structured prediction) with explicit consent and model-specific use notes.
4. Connect integrated specialist adapters to the Knowledge Universe and venture workflows with provenance, per-task cloud consent, artifact storage and evaluation; build PDF page rendering and attachment UX.
5. OpenAI-compatible adapter and native OpenAI, Anthropic and Gemini adapters.
6. Streaming, cancellation, usage records and explicit task routing/fallback.
7. Evaluation harnesses and per-task model recommendations.
