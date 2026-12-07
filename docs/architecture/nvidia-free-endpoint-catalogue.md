# NVIDIA API Catalog — Free Endpoint Catalogue

**Snapshot checked:** 2026-12-07  
**Source of truth:** [NVIDIA API Catalog model directory](https://build.nvidia.com/models)  
**Snapshot count:** 37 entries marked **Free Endpoint** by NVIDIA on the check date.

This catalogue includes every Free Endpoint entry shown in the four-page NVIDIA model directory at the time of review. It includes third-party publishers hosted through the NVIDIA catalog as well as NVIDIA-published models. A publisher is not necessarily NVIDIA. Entries marked **Downloadable + Free Endpoint** support both catalog download availability and a hosted free endpoint; download availability does not mean the hosted endpoint and local deployment share the same limits or setup.

Free Endpoint is a time-sensitive catalog label, not a promise of unlimited usage, permanent availability, production SLA, or zero-cost use under every circumstance. NVIDIA Developer Program access is for prototyping, research, development and testing; NVIDIA states that production use requires an NVIDIA AI Enterprise license. NVIDIA Developer Program access is for prototyping, research, development and testing; NVIDIA states that production use requires an NVIDIA AI Enterprise license. Account eligibility, rate limits, endpoint policies, model-specific terms and availability apply. Recheck the live catalog before enabling or recommending a model. This file is a curated snapshot, not a replacement for live provider discovery.

## General reasoning, chat, coding and agentic work

| Model | Publisher | Catalogue access | Best suited for |
|---|---|---|---|
| Inkling 2 Small | Thinking Machines | Free Endpoint | A small general model candidate. NVIDIA's catalogue listing currently gives no task-specific model-card description, so SIDON should treat its strengths and tool support as unverified until the model card and an evaluation are checked. |
| kimi-k3.1-pro | Moonshot AI | Downloadable + Free Endpoint | Long-context agentic coding, 3D modelling and finance-oriented workflows; the catalogue describes a 1M-token context model. |
| Mistral Large 4 | Mistral AI | Free Endpoint | General reasoning over text and images, structured outputs and function/tool calling; suitable as a broad assistant candidate after tool-call compatibility is tested. |
| Nemotron 3.5 Bolt E4B | NVIDIA | Free Endpoint | Compact reasoning, tool calling and agentic chat; a candidate for lighter, faster agent interactions. |
| minimax-m3.1-flash | MiniMax | Free Endpoint | Multimodal coding, agentic workflows, computer-use tasks and cybersecurity-oriented work. |
| nemotron-3.5-super-vl-120b-a12b | NVIDIA | Free Endpoint | Multimodal reasoning, coding and tool-calling tasks where image understanding is useful. |
| Step 5 Preview | StepFun | Free Endpoint | Preview model for large-context reasoning and tool use with text/image input; treat as preview and evaluate stability before depending on it. |
| glm-5-3-flash | Z.ai | Free Endpoint | Multimodal reasoning and tool-calling chat, including text and image understanding. |
| nemotron-3.5-lightning-30b-a3b | NVIDIA | Downloadable + Free Endpoint | Fast specialist agentic tasks where domain accuracy and low-latency reasoning matter. |
| nemotron-3-ultra-550b-a55b | NVIDIA | Downloadable + Free Endpoint | High-capability agentic reasoning, coding, planning, tool calling and very long-context tasks; likely a hosted-first option for many personal machines. |
| laguna-xs-2.1 | Poolside | Free Endpoint | Long-horizon agentic coding and terminal tasks; a strong candidate for software-engineering agent evaluation. |
| nemotron-3-nano-omni-30b-a3b-reasoning | NVIDIA | Downloadable + Free Endpoint | Omni-modal reasoning across images, video, speech and text; useful for multimodal assistant workflows. |
| PaliGemma | Google | Free Endpoint | Vision-language understanding: interpret visual inputs and produce informative text responses. Treat as a vision specialist rather than a default coding/chat model. |

## Retrieval, document understanding and structured data

| Model | Publisher | Catalogue access | Best suited for |
|---|---|---|---|
| nemotron-3.5-rerank-1b | NVIDIA | Free Endpoint | Rerank text or document-image passages by relevance to a query; use after candidate retrieval to improve ordering. |
| nemotron-3.5-rerank-8b | NVIDIA | Free Endpoint | Higher-capacity multimodal passage reranking for retrieval pipelines; compare quality/latency against the 1B variant. |
| nemotron-3.5-embed-1b | NVIDIA | Free Endpoint | Generate embeddings for text and document-image retrieval; a candidate for Knowledge Universe semantic search. |
| nemotron-3.5-embed-8b | NVIDIA | Free Endpoint | Higher-capacity text/document-image embeddings for retrieval; evaluate against the 1B model on SIDON's own knowledge corpus. |
| nemotron-3.5-parse | NVIDIA | Free Endpoint | Parse page images into text, tables and document layout; use for document ingestion and structured extraction. |
| gliner2-pii | Fastino | Free Endpoint | Detect personally identifiable information spans and confidence scores; use as a privacy-screening component, not as a general assistant. |
| Kumo Tabular | NVIDIA | Downloadable + Free Endpoint | Classification and regression over structured tabular data using in-context learning; suited to prediction from business tables. |
| Kumo Relational | NVIDIA | Downloadable + Free Endpoint | Predictions over related, multi-table datasets; useful when relationships between tables matter and flattening loses context. |

## Safety, privacy and specialist reasoning

| Model | Publisher | Catalogue access | Best suited for |
|---|---|---|---|
| GLiNER2 PII | Fastino | Free Endpoint | Extract PII spans, labels and confidence scores across 42 types; it detects but does not redact. Requires explicit consent because the text is sent to NVIDIA. |
| nemotron-3.5-content-safety | NVIDIA | Downloadable + Free Endpoint | Multilingual, multimodal detection of unsafe or toxic content; use as a safety-classification component with policy-owned decisions. |
| llama-3.1-nemotron-safety-guard-8b-v3 | NVIDIA | Free Endpoint | Multilingual content-safety and moderation support; use to classify content, not to replace SIDON's deterministic authorization and policy engine. |
| rfd4-proteina | IPD | Free Endpoint | Generative protein, enzyme, binder and antibody design; highly specialized scientific use, not a software-agent model. |
| ising-calibration-1.5-31b | NVIDIA | Downloadable + Free Endpoint | Understand quantum-computing calibration experiment plots and produce structured technical text. |
| ising-calibration-1-35b-a3b | NVIDIA | Downloadable + Free Endpoint | Understand quantum-computer calibration charts across qubit modalities; specialized scientific visual analysis. |

## Vision, video, audio and physical-world models

| Model | Publisher | Catalogue access | Best suited for |
|---|---|---|---|
| 3D Body Pose | NVIDIA | Downloadable + Free Endpoint | Estimate 3D human body pose from video; a computer-vision capability, not conversational AI. |
| cosmos3-nano | NVIDIA | Downloadable + Free Endpoint | Generate images, videos and action predictions from text, visual inputs and spatial controls; use in media/physical-AI pipelines with its required input screening and watermarking. |
| cosmos3-nano-reasoner | NVIDIA | Downloadable + Free Endpoint | Reason about images and videos to understand physical-world scenes; useful for visual scene interpretation. |
| synthetic-video-detector | NVIDIA | Downloadable + Free Endpoint | Detect AI-generated/synthetic video; a media-authenticity classification component. |
| Active Speaker Detection | NVIDIA | Downloadable + Free Endpoint | Detect and track which visible speaker is active in video; useful for meeting/video understanding pipelines. |
| Background Noise Removal | NVIDIA | Downloadable + Free Endpoint | Remove unwanted background noise to improve speech intelligibility before speech recognition or voice interaction. |
| Studio Voice | NVIDIA | Downloadable + Free Endpoint | Enhance noisy or reverberant speech recordings toward studio-quality audio; useful as a voice-input preprocessing stage. |
| riva-translate-4b-instruct-v2 | NVIDIA | Free Endpoint | Translate text across 37 languages; use as a translation subsystem rather than general reasoning. |

## Autonomous-driving perception models

| Model | Publisher | Catalogue access | Best suited for |
|---|---|---|---|
| streampetr | NVIDIA | Free Endpoint | Temporal 3D object detection for autonomous-driving scenes; specialized perception research. |
| sparsedrive | NVIDIA | Free Endpoint | End-to-end autonomous-driving perception, prediction and planning using sparse scene representations. |
| bevformer | NVIDIA | Free Endpoint | Multi-frame bird's-eye-view 3D perception for autonomous-driving scenes. |

## How SIDON should expose these models

- Show every entry in the NVIDIA catalogue with its publisher, exact catalog name, access label, official source, last-checked timestamp and workload tags.
- Separate general assistant candidates from specialist models. A reranker, embedding model, OCR/parser, safety classifier, translation model or autonomous-driving model must not appear as a general chat choice unless its official API explicitly supports that operation.
- Before enabling an endpoint, discover its official API identifier, endpoint path, request schema, response schema, modalities, limits and tool/structured-output support from that model's API reference. Do not infer these from the display name.
- Test each model connection and operation independently. A Free Endpoint badge does not prove OpenAI-compatible chat semantics.
- Keep the catalogue refreshable and record additions, removals, deprecations and access-label changes. Never silently route to a replacement model.
- Route specialist models through typed capability interfaces (embeddings, reranking, document parsing, OCR, speech, translation, safety, structured prediction, vision/video) instead of treating everything as chat completion.

## Sources and verification

- [NVIDIA API Catalog — all models](https://build.nvidia.com/models) — live model list and Free Endpoint / Download Available filters.
- [NVIDIA API Catalog — NVIDIA publisher models](https://build.nvidia.com/nvidia) — NVIDIA-published model subset.
- [NVIDIA NIM API Quickstart](https://docs.api.nvidia.com/nim/docs/api-quickstart) — hosted endpoint access and API usage.
- [NVIDIA NIM product FAQ](https://docs.api.nvidia.com/nim/docs/product) — NVIDIA Developer Program access and prototyping terms.
- [Kumo Tabular model card](https://build.nvidia.com/nvidia/kumo-tabular) and [Kumo Relational model card](https://build.nvidia.com/nvidia/kumo-relational) — structured-data task descriptions.


## Verified API transports not yet integrated

These endpoints have an official invocation reference and are recorded in the Model Hub with their exact REST endpoint or NVCF function ID. They are **verified, not callable through SIDON yet**.

| Model | Transport | Official invocation | Important input/output constraints |
|---|---|---|---|
| RFD4 Proteina | REST JSON | `https://health.api.nvidia.com/v1/biology/ipd/rfd4-proteina/generative` | Annotated mmCIF/condition-spec inputs; long-running protein/enzyme/binder/antibody design; requires a guarded biological-design workflow |
| Cosmos 3 Nano | REST JSON | `https://ai.api.nvidia.com/v1/cosmos/nvidia/cosmos3-nano` | Multi-mode image/video/action generation; media is returned as base64 and must be persisted as a managed artifact |
| 3D Body Pose | gRPC | `grpc.nvcf.nvidia.com:443`, function `254b3621-bb66-4b7b-9c89-621c352b4d91` | H.264 MP4 video, up to 100 MiB |
| Synthetic Video Detector | gRPC | `grpc.nvcf.nvidia.com:443`, function `847b6e53-0133-452d-ab85-d7acf3ace723` | H.264 MP4; variable-frame-rate videos unsupported; compression can reduce accuracy |
| Active Speaker Detection | gRPC | `grpc.nvcf.nvidia.com:443`, function `f286f937-05c4-454b-8312-fba67a2a6fa7` | Video, audio and diarization JSON; optional isolated speech track |
| Studio Voice | gRPC | `grpc.nvcf.nvidia.com:443`, function `3f0aeba3-6d91-4465-b8cc-2aef355186` | 16-bit mono WAV; up to 32 MB and six minutes; transactional and streaming modes |
| StreamPETR | REST binary/redirect | `https://ai.api.nvidia.com/v1/av/nvidia/streampetr` | Returns a 302 redirect to a temporary pre-signed S3 ZIP; requires safe redirect and artifact-download handling |

Four entries still need an exact supported invocation reference: Cosmos 3 Nano Reasoner, Ising Calibration 1 35B A3B, SparseDrive and BEVFormer. Do not use placeholder/example.com endpoints as production invocation URLs.



### Integrated gRPC adapter

**Background Noise Removal (BNR)** is now integrated through the NVCF gRPC endpoint `grpc.nvcf.nvidia.com:443`, function `c95bfe76-c553-4975-bc18-8ef9d6e2666b`, service method `/nvidia.ai4m.bnr.v1.BNR/EnhanceAudio`. SIDON supports 16-bit PCM mono WAV at 16 kHz or 48 kHz, up to 35 MB and six minutes. The native command requires founder authorization and explicit cloud consent, stages the input under app data, removes it after processing and writes the enhanced WAV to the managed artifact directory.

