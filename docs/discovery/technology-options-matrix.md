# SIDON Technology Options Matrix

**Status:** Preliminary evaluation framework — no final selections  
**Purpose:** turn preferences and current implementation into explicit, testable architecture decisions.

## 1. Evaluation rules

- Score options only after the requirements and constraints are understood.
- Separate hard constraints from preferences.
- Record product/version/date, official documentation, limitations and operational cost.
- Benchmark uncertain performance or platform capability rather than guessing.
- Prefer replaceable boundaries where vendor-specific functionality is unavoidable.
- Do not introduce multiple databases, brokers, vector stores or microservices without a concrete need.
- A technical spike is not production implementation; keep it isolated and disposable.
- A selected technology must have an operational owner and migration/exit plan.

## 2. Application and client architecture

| Option | Strengths | Risks / limitations | Required validation |
|---|---|---|---|
| Next.js App Router + Tauri 2 | Preferred shared React app candidate; strong public-web routing and server rendering options; can statically export assets for a native shell | Static export excludes server-dependent features such as Server Actions, request-dependent handlers, cookies, rewrites and ISR; Tauri cannot run a Next.js Node server merely by loading a webview | Build one representative authenticated app route as static assets; test deep links, client routing, assets, auth refresh, API calls and Tauri dev/build |
| Current React/Vite SPA + Tauri 2 | Existing code already uses it; simple static frontend and native integration | User does not want Vite as the long-term application UI platform; public SEO and server-rendered pages require additional strategy | Establish migration cost and confirm if Vite is only a dev/build tool or a product constraint |
| Next.js web server + static Tauri frontend | Full Next.js server features for web; static app bundle for native shell; backend API remains authoritative | Potentially separate build targets and conditional code; must avoid accidental reliance on server-only features in native client | Test whether one shared component/domain package can support both targets without duplicated business logic |
| Fully native client per platform | Maximum platform control | Duplicated UI and feature delivery; higher maintenance | Keep as fallback only if cross-platform shell cannot meet key capabilities |

**Current preference:** Next.js + Tauri 2. **Hard constraint:** do not introduce Capacitor. This remains an architecture choice to validate, not an instruction to migrate before the ADR.

## 3. Desktop and Android shell

Tauri 2 is the preferred native shell direction. Tauri's official plugin support is capability-specific; a plugin may be full, partial or unsupported on Android.

Android OS background limits are especially important:
- Background service startup is restricted.
- Foreground services require visible user awareness and appropriate service types/permissions.
- Android 12+ restricts foreground-service starts from the background except for defined exemptions.
- WorkManager and push delivery are generally more appropriate for deferred/scheduled work.

**Architecture implication:** the Android app should be a first-class client and approval/notification surface, not the sole always-on workflow host. The cloud runtime should continue durable business work. Device-local tasks must clearly report queued, waiting for device, interrupted or completed states.

Required spike:
- Android app build and installation on a physical device.
- Secure credential storage and device registration.
- Push notification and deep link.
- File access and upload/download.
- Audio permission and push-to-talk lifecycle.
- Background sync with WorkManager.
- App termination, force-stop, battery saver and network loss.
- Capability matrix across Linux desktop, Android and web.

## 4. Cloud and local execution

| Option | Strengths | Risks / limitations | Required validation |
|---|---|---|---|
| Local runtime only | Strong local file access, privacy and offline operation; current SIDON foundation | Cannot provide always-on work when device is off or unavailable; mobile background constraints | Keep for local tools and offline tasks, not the only autopilot runtime |
| Cloud runtime only | Always-on durable work, shared web/mobile access and easier central notifications | Requires secure local-file access strategy, data processing controls and cloud availability | Evaluate data ownership, local file bridge and disconnected behaviour |
| Hybrid local + cloud | Cloud durable workflows plus local filesystem/native execution and offline capability | Requires explicit data ownership, device identity, sync protocol, conflict handling and local/cloud capability routing | Model task placement, event sync, retries, device offline and reconnect |

**Working hypothesis:** hybrid execution with a cloud control/execution plane and a scoped local runtime. Validate the boundaries and avoid duplicate domain logic.

## 5. Durable workflow engine

| Candidate | Strengths | Risks / limitations | Required validation |
|---|---|---|---|
| Application-owned state machine + database/outbox | Maximum control; smallest external dependency; fits current TypeScript domain foundation | Team must implement leases, timers, retries, worker recovery, event replay, versioning and operational tooling correctly | Prototype crash recovery, delayed waits, approval waits, idempotent external side effects and worker failover |
| Cloudflare Workflows | Durable multi-step execution, persisted step results, retries, sleep/wait, natural fit with Workers ecosystem | Platform coupling; evaluate event ingestion, local dev, concurrency, runtime constraints, long-lived state, pricing and portability | Implement a small workflow with webhook trigger, delayed wait, approval event, retry and cancellation |
| Temporal | Mature durable execution model, event history, timers, retries, worker recovery and language support | Additional operational and conceptual complexity; deployment/hosting and cost must be evaluated | Prototype same workflow and compare reliability, developer ergonomics, visibility and operating burden |

No selection is made. Compare candidates against:
- Durable timers and recurring schedules.
- Wait for external/customer events.
- Human approval waits and expiry.
- Idempotency and duplicate webhook delivery.
- Leases and concurrent workers.
- Retry policy, backoff and dead-letter/exception handling.
- Cancellation, pause, compensation and recovery.
- Workflow versioning and migration.
- Auditability, replay and operational visibility.
- Local development, testing, pricing and portability.

## 6. Data and storage

| Concern | Candidate options | Required decision criteria |
|---|---|---|
| Local device store | SQLite (current) | Offline use, encryption, migrations, sync, backup and corruption recovery |
| Cloud transactional database | PostgreSQL; managed alternatives | Multi-tenant isolation, transactions, concurrency, operational burden, cost and portability |
| Edge/serverless database | Cloudflare D1 or similar | Transaction limits, region/consistency model, concurrency, workflow integration and migration path |
| Object/file storage | R2, S3-compatible or managed object storage | Signed access, tenant boundaries, versioning, lifecycle, retention, malware scanning, cost and egress |
| Search | PostgreSQL/SQLite full text, dedicated search later | Exact search, filters, freshness, language support, rebuildability |
| Vector retrieval | Provider-neutral index after benchmark | Recall, precision, privacy, latency, cost, index rebuild and tenant filtering |
| Graph | Canonical relational records + graph projection initially | Provenance, traversals, query cost and need for dedicated graph infrastructure |

Do not treat local SQLite and cloud PostgreSQL as interchangeable. Define canonical ownership, local replicas/caches, sync cursors, conflict policy and migration semantics first. Row-level security is defense in depth, not the entire tenant-isolation design.

## 7. Identity and security

Compare managed identity with application-owned identity. Required capabilities:
- Public signup and account recovery.
- Email verification and abuse prevention.
- Passkeys/MFA and step-up authentication.
- Organisation invitations and membership lifecycle.
- Roles and resource-scoped grants.
- Session/device registration, revocation and lost-device handling.
- Service identities for workers and integrations.
- Secret storage per platform.
- Tenant-aware audit and support access.

The current identity store is local and founder-centric. Do not extend it into public SaaS without a deliberate identity/tenant ADR.

## 8. AI and agent runtime

Evaluate:
- Custom bounded agent harness versus framework candidates.
- Provider-neutral inference gateway and model capability registry.
- Tool broker with server-side authorization.
- Per-tenant and per-run context isolation.
- Sandboxing and untrusted content protection.
- Run budgets, usage accounting, cancellation and traceability.
- Model/agent/skill evaluation and version pinning.

The current conversation model gateway supports Ollama and NVIDIA NIM. The repository's free-model policy and the needs of a public multi-tenant product must be reviewed explicitly; do not silently change the existing policy or assume it is commercially sustainable.

## 9. Communication and payments

### Messaging

- WhatsApp Business Platform must use official APIs and obey approved-template, customer-service-window, consent/opt-in and opt-out requirements.
- Email, SMS, push and in-app notifications need a unified preference and event model.
- Message delivery is not equivalent to message read or customer response.
- Outreach discovery does not itself grant permission to contact a person.

### Ghana payment candidates

| Provider | Evidence found | Questions before selection |
|---|---|---|
| Paystack | Ghana mobile money includes MTN, Telecel and AirtelTigo; webhook-based payment confirmation | Merchant eligibility, fees, settlement, refunds, recurring support, account requirements |
| Hubtel | Collections, checkout, invoices, refunds, status reconciliation, payouts and SMS APIs | IP allowlisting, account onboarding, fees, production access, webhook/reconciliation semantics |
| Flutterwave | Ghana mobile money in GHS; MTN, Telecel and AirtelTigo; webhook plus transaction verification | Merchant availability, fees, settlement, refund flow, support and production account limits |

Payment architecture must treat provider events as untrusted until signature and transaction details are verified. Model-generated claims or browser redirect success must never mark an invoice paid.

## 10. Immediate technical spikes (after requirements are stable)

1. Next.js static build loaded by Tauri 2 on Linux.
2. The same shared frontend package deployed to web and built for Android Tauri.
3. Android background notification/sync behaviour under force-stop and battery restrictions.
4. Cloudflare Workflows versus Temporal versus a minimal application-owned workflow prototype.
5. Local SQLite plus cloud PostgreSQL ownership/sync model.
6. Tenant isolation tests across database, object storage, queues, search and logs.
7. Hubtel versus Paystack versus Flutterwave payment sandbox and webhook verification.
8. Official WhatsApp Business integration proof with opt-in/template/opt-out lifecycle.

Only the spikes needed to resolve real uncertainty should be run. No production feature code is authorised by this matrix.
