# ADR 0018 — Provider-neutral Model Hub and Multi-provider Inference

- **Status:** Accepted product direction; implementation phased
- **Date:** 2026-12-07
- **Decision owners:** SIDON project owner
- **Related:** ADR 0007, ADR 0014, ADR 0017; [Model Hub architecture](../architecture/model-hub.md)

## Context

SIDON's intelligence must not depend on one model vendor, one API key, or cloud connectivity. The founder wants to combine local models (starting with Ollama), hosted NVIDIA NIM/API Catalog endpoints (including free development endpoints), major commercial APIs, and compatible self-hosted inference servers. The same agent and conversation contracts must work across these choices.

The model ecosystem changes quickly. Provider model IDs, endpoint availability, free-tier quotas, context limits, modalities, tool support, pricing and terms can change independently. A static list or a provider-specific agent implementation would create lock-in and stale assumptions.

## Decision

Build a first-class **SIDON Model Hub** as part of the trusted runtime and foundation, before real assistant conversations and agent execution are enabled.

The Model Hub consists of:
1. **Provider connections** — named, testable connections for local, hosted and gateway providers.
2. **Provider adapters** — provider-specific protocol/authentication implementations behind a stable internal inference contract.
3. **Model registry** — discovered and curated model metadata, including provider/model identity, publisher, modalities, capabilities, context/output limits, tool/function calling, structured output, status, availability, pricing/quota classification, source and last-verified time.
4. **Model profiles** — reusable configurations that bind a model to safe generation defaults and supported capabilities.
5. **Task routing** — explicit model assignments for conversation, planning/reasoning, coding, research/summarization, embeddings, reranking, speech, vision and other supported task classes.
6. **Usage and reliability records** — latency, token usage where available, errors, estimated cost, quota signals and provider health.
7. **Fallback policy** — explicit, capability-compatible alternatives with user-visible disclosure. Never silently switch a request to a materially different provider, privacy boundary or paid endpoint.
8. **Model catalogue experience** — searchable provider/model catalogue with strengths, limitations, deployment requirements and a clear explanation of why a model is recommended for a task.

Initial provider priorities:
- Ollama local daemon, including local model discovery, installed model inventory, pull/pull progress, connection health and chat generation.
- NVIDIA NIM/API Catalog hosted endpoints, including every model currently exposed as a free development endpoint, not only models published by NVIDIA. Publisher and endpoint class must remain explicit.
- Generic OpenAI-compatible endpoint for LM Studio, vLLM and compatible services.
- Native adapters for OpenAI, Anthropic and Google Gemini, with other providers added through the adapter contract.

A provider may expose more than one protocol. Do not force incompatible APIs into a superficial generic adapter: preserve native adapters where request semantics, tool calling, multimodality, streaming or authentication differ.

## Trust and security boundaries

- The desktop renderer never reads back stored provider secrets and never calls model APIs directly. A one-time credential input may pass through the UI when the founder saves or replaces a key; it must remain only in the active password input until save succeeds, then be cleared immediately; it must never be written to persistent browser storage or logs.
- Provider credentials are stored through the native host's OS-backed secure storage. Linux is the first implementation target and uses the desktop Secret Service; Windows and macOS stores are future adapters. Stored secrets are never returned to the renderer.
- Local endpoints are treated as untrusted network services. Validate endpoint schemes/hosts, prevent SSRF and unsafe redirects, and make remote-host access an explicit configuration.
- The runtime authenticates and authorizes every request, validates scope and task policy, and records model/provider identity for each inference.
- Model output is untrusted data. It cannot grant permissions, change scope, approve actions, bypass policy or call tools directly.
- Provider/model choice does not change organization or venture isolation.
- Do not send venture data to a cloud provider unless that provider is explicitly selected/allowed by the founder's data policy.
- Do not silently fail over from local to cloud or from a free endpoint to a paid endpoint.
- API keys must never appear in logs, diagnostics, exported traces or model prompts; the only UI exception is the transient one-time password input before secure storage.
- Usage limits, rate limits, provider terms, retention and data handling must be visible where known and revalidated when connections are tested.

## NVIDIA catalogue policy

SIDON will catalogue all entries that NVIDIA's official API Catalog currently marks as **Free Endpoint**, regardless of the model publisher. This is deliberately different from claiming that every entry is an NVIDIA-owned model. Each entry must show:
- Publisher and exact provider model identifier.
- Official NVIDIA catalogue/model page.
- Primary and secondary intended workloads, grounded in publisher documentation.
- Whether it is a general-purpose language model or a specialist model (embedding, reranking, parsing, OCR, speech, translation, safety, image/video, structured-data, etc.).
- Input/output modalities and supported API features only when documented or verified.
- Free endpoint status, last checked date, and a warning that free access is subject to NVIDIA account eligibility, rate limits, availability, model terms and catalogue changes.
- Local/downloadable availability separately from hosted endpoint availability.

Do not recommend every NVIDIA endpoint as a general chat model. Specialist models should be routed to the matching subsystem and omitted from the general assistant picker unless they support that task.

The initial 37-entry catalogue snapshot, with individual workload notes, is recorded in [NVIDIA Free Endpoint Catalogue](../architecture/nvidia-free-endpoint-catalogue.md). The catalogue is a maintained snapshot with a source and verification timestamp, not a promise that a model remains free forever. Prefer official metadata/API discovery when available; retain a curated, version-controlled fallback catalogue so SIDON remains useful offline.

## Routing and founder control

- The founder can select a default model/provider and override it per conversation, department, agent or task.
- Agent definitions declare task requirements and capability needs; they do not hard-code a vendor.
- The router selects only from founder-approved, policy-eligible models that satisfy required capabilities.
- Recommendations may use task fit, measured quality, latency, cost, availability and privacy policy. Recommendations must be explainable.
- Automatic routing and fallback are opt-in and inspectable. The exact model used is always visible.
- Never treat a provider's free tier as a guaranteed zero-cost or unlimited resource. NVIDIA Developer Program hosted endpoints are for prototyping, research, development and testing; production use requires an NVIDIA AI Enterprise license.

## Implementation sequence

1. Define provider-neutral contracts, registry schema, credential boundary and ADR-backed task capability taxonomy.
2. Implement connection management and model discovery for Ollama and NVIDIA NIM.
3. Implement generic OpenAI-compatible and native commercial adapters.
4. Add a verified NVIDIA free-endpoint catalogue with per-model use-case notes.
5. Integrate the Model Hub into persistent conversations and the model gateway.
6. Add task routing, usage accounting, fallback controls and agent model profiles.
7. Add model evaluation/benchmarking against SIDON's real tasks before recommending default assignments.

## Consequences

- Provider integration is a platform foundation, not a feature owned by the chat UI.
- Agent definitions and department responsibilities remain portable across model vendors.
- Model catalogue data needs ongoing refresh and provenance.
- Local and cloud inference coexist, but privacy and cost boundaries remain explicit.
- Model routing must not be allowed to become an invisible autonomy or permission system.

## Revisit triggers

Revisit provider priorities, adapters or catalogue synchronization when official APIs change, provider terms change, local hardware changes, measured quality/cost evidence favors another approach, or the runtime security model changes.
