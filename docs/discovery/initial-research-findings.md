# Initial Market and Technology Research Findings

**Status:** Preliminary desk research — not a product or technology decision  
**Research date:** 2026-12-12  
**Important:** Vendor pages describe vendor-reported capabilities. They are useful for feature mapping, not independent proof of reliability, adoption or performance.

## 1. Early product landscape

### AI business operators and workflow execution

**Polsia (research requires identity clarification).** Search surfaced two distinct web presences using the Polsia name: `polsiahq.com` describes an AI execution engine for back-office workflows, while another Polsia-branded site describes a broader AI co-founder that plans, codes and markets a company. Do not merge their claims or assume they are the same legal/product entity without further verification.

- The PolsiaHQ product page describes workflow interpretation from natural-language process descriptions, integrations with existing systems, exception handling, scheduled/triggered workflows, retries and audit logs.
- This validates demand for a non-code interface that turns business processes into durable execution, but SIDON's target is broader than back-office workflow automation.
- Research source: [PolsiaHQ product](https://polsiahq.com/product), [PolsiaHQ about](https://polsiahq.com/about).

### General AI workforce and assistant products

**Lindy** presents an AI assistant/agent product that can handle browser tasks, connect to other AI applications and work through integrations. Its product material is useful for researching delegated tasks, connected apps, natural-language operation and browser-based execution. Vendor claims need hands-on validation and plan/region checks.

- Research source: [Lindy product](https://www.lindy.ai/product).

### Field-service operations

**Jobber** is a useful reference for a tradesperson/service-provider workflow. Its public feature pages combine quotes, scheduling, assigning team members, job tracking, invoices, payments, customer communications and reminders.

- Product lesson: service work is not just CRM plus chat. The workflow has a connected lifecycle from enquiry/quote to scheduled visit, assigned worker, job completion, invoice and payment.
- SIDON should model real job state, assignment, location/time, evidence and customer communication rather than treating these as generic agent tasks.
- Research source: [Jobber field-service features](https://www.getjobber.com/features/field-service-management-software/), [Jobber features](https://www.getjobber.com/features/).

### Freelancer and client-service operations

**HoneyBook** is a useful reference for freelancers and client-service businesses. Its public materials combine proposals, contracts, invoices, payments, questionnaires and meeting scheduling in a single client-facing flow.

- Product lesson: clients should not need to understand the internal admin system; a single clear proposal/booking/payment journey can join several operational records.
- Research source: [HoneyBook proposals for freelancers](https://www.honeybook.com/product/proposal-software/freelancers), [HoneyBook invoices for freelancers](https://www.honeybook.com/product/online-invoices/freelancers).

## 2. Initial product hypotheses from this research

These are hypotheses to validate with users, not final architecture decisions:

1. SIDON's differentiator should be the combination of an adaptive operating environment, persistent context, proactive intelligence, human + AI collaboration and governed execution—not merely a larger catalogue of AI agents.
2. The product must adapt its language and workflows to the user's actual work. A plumber should work with enquiries, jobs, appointments, estimates and payments; a developer should work with repositories, issues, changes, tests and releases.
3. The user should not have to configure a generic automation graph to get started. Natural-language setup and contextual structured inputs should generate a transparent, editable operating plan.
4. Durable execution, exception routing, approvals, retries and an audit history are foundational, not optional polish.
5. Business workflows should be composed from reusable primitives while preserving domain-specific semantics. An invoice is not just a document; a payment is not just a task completion.
6. Human collaborators are a core operational reality in field and service businesses. The AI must coordinate rather than falsely claim physical work.
7. Opportunity discovery and outbound communication must be designed around source permissions, consent, platform policy, contact preferences and opt-out—not indiscriminate scraping or mass messaging.

## 3. Technology research: initial evidence

### Next.js as a shared web application foundation

The official Next.js static-export guide says a Next.js application can produce static assets for hosting on a static web server. It also lists unsupported features in static-export mode, including Server Actions, request-dependent route handlers, cookies, headers, rewrites, redirects, proxy and ISR.

Implication for SIDON: Next.js may be a candidate for a shared React UI that is statically built for a Tauri webview, but the application must not depend on Next.js server-only features inside the native client. A separate authenticated backend/control plane would own identity, data access and side effects. The web deployment may use a Node server or static export depending on requirements.

- Source: [Next.js static exports](https://nextjs.org/docs/app/guides/static-exports), [Next.js deployment options](https://nextjs.org/docs/app/getting-started/deploying).

### Tauri 2 as desktop/mobile shell

Official Tauri documentation provides mobile-target prerequisites, a Google Play distribution path and a plugin model that can include Android-specific Kotlin implementation. Tauri's plugin support table is capability-specific; individual plugins can be partial or unsupported on Android.

Implication for SIDON: Tauri 2 is a credible shell candidate for desktop and Android, but “one codebase” does not mean every native feature behaves identically. We need a capability matrix and small proof-of-concept for notifications, secure storage, background execution, file access, audio, deep links and app lifecycle on each platform.

- Sources: [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/), [Tauri plugin support](https://v2.tauri.app/plugin/), [Tauri plugin development](https://v2.tauri.app/develop/plugins/), [Tauri Google Play distribution](https://v2.tauri.app/distribute/google-play/).

### Durable workflow execution

Temporal's official durable-execution documentation describes persisting workflow progress and event history so work can resume after worker/process failures. It distinguishes transient failures, permanent failures requiring intervention and expected negative business outcomes.

Implication for SIDON: any workflow engine evaluation must explicitly cover durable timers, waits for human approval, retries, idempotency, worker crashes, event history, cancellation and recovery. A simple in-process queue or cron scheduler is not sufficient for the autopilot promise. Temporal is a candidate to evaluate, not a selected dependency.

- Sources: [Temporal durable execution](https://docs.temporal.io/durable-execution), [Temporal tasks](https://docs.temporal.io/tasks).

### Cloudflare Workflows as a durable-execution candidate

Cloudflare Workflows documents durable multi-step applications that persist step results, retry failed steps, sleep/wait and resume after failures. Its guidance stresses granular, idempotent steps. Cloudflare also describes Workflows and Agents as complementary: workflows handle durable background execution while agents handle real-time interaction.

Implication for SIDON: Cloudflare Workflows should be included in the evaluation alongside Temporal and an application-owned workflow engine, particularly because SIDON already has a Cloudflare-oriented technology preference. Evaluation must include external event waits, human approvals, execution isolation, long-running task semantics, portability, observability, limits, pricing and local-development ergonomics. No selection is made here.

- Sources: [Cloudflare Workflows](https://developers.cloudflare.com/workflows/get-started/guide/), [sleeping and retrying](https://developers.cloudflare.com/workflows/build/sleeping-and-retrying/), [Agents with Workflows](https://developers.cloudflare.com/agents/concepts/workflows/).

### Tenant isolation and PostgreSQL row-level security

PostgreSQL's official documentation explains that row-level security policies can restrict which rows a database role can read or modify. When RLS is enabled and no policy applies, access is default-deny. Table owners normally bypass RLS unless configured otherwise; superusers and roles with BYPASSRLS always bypass it.

Implication for SIDON: RLS can be one defence-in-depth layer, but it is not a complete multi-tenant security architecture. Application authorization, database role design, owner/bypass controls, connection context, background workers, storage, search, caches, logs and backups all need tenant isolation and adversarial tests.

- Sources: [PostgreSQL row security](https://www.postgresql.org/docs/current/ddl-rowsecurity.html), [PostgreSQL CREATE POLICY](https://www.postgresql.org/docs/current/sql-createpolicy.html).

### Android background execution constraints

Android's official guidance documents restrictions on background services and foreground-service startup. For apps targeting Android 12/API 31 and later, foreground services generally cannot be started from the background except for defined exemptions. Android recommends choosing an appropriate background-work API, commonly WorkManager, and notes further restrictions for foreground-service types and newer Android versions.

Implication for SIDON: mobile cannot be the dependable always-on execution host. Android should primarily be a client for the cloud runtime, with local work scheduled only within platform-approved APIs and clearly communicated constraints. Notifications can alert the user; the cloud runtime should continue the durable business workflow independently.

- Sources: [Android background tasks overview](https://developer.android.com/develop/background-work/background-tasks), [foreground-service background-start restrictions](https://developer.android.com/develop/background-work/services/fgs/restrictions-bg-start), [Android background-task restrictions](https://developer.android.com/develop/background-work/background-tasks/bg-work-restrictions).

## 4. Ghana-first commercial integration observations

### Hubtel as a Ghana-first candidate

Hubtel's developer documentation exposes APIs for direct mobile-money collections, hosted checkout, itemised invoices with payment links, transaction status reconciliation, refunds, payouts and SMS. It requires a merchant account, API credentials and an allowlisted server IP for business APIs.

Implication for SIDON: Hubtel is a serious local integration candidate, particularly where collections, invoicing and SMS need to work together. Merchant onboarding, fees, settlement, webhook behaviour, supported account types and production eligibility must be verified directly before selection.

- Sources: [Hubtel API reference](https://developers.hubtel.com/docs/api), [Hubtel developer portal](https://developers.hubtel.com/).

### Paystack mobile money

Paystack's Ghana documentation lists MTN Mobile Money, AirtelTigo Money and Telecel Cash, with GHS currency for mobile-money transactions. The documented flow is server-side charge initialization, customer approval on their handset and a `charge.success` webhook confirmation. Paystack also describes webhook verification and transaction status handling as part of the payment lifecycle.

Implication for SIDON: payments must be represented as provider-backed state machines. Never mark an invoice paid based only on a model response, customer message or client-side redirect. Verify authenticated webhooks and/or provider transaction status before fulfilment or reconciliation.

- Sources: [Paystack Ghana mobile money](https://paystack.com/docs/v2/gh/payments/channels/mobile-money), [Paystack Ghana payments](https://paystack.com/docs/v2/gh/payments/).

This is an initial provider capability observation, not a final decision to use Paystack or a statement that every merchant/account is eligible.

### Flutterwave Ghana mobile money

Flutterwave documents Ghana mobile-money collections in GHS and supports MTN, Telecel and AirtelTigo networks. Its documented flow requires a webhook and transaction verification; the documentation explicitly says not to rely on the success page or webhook alone before fulfilling an order. This is another candidate for a provider comparison, not a selected provider.

- Sources: [Flutterwave Ghana mobile money](https://developer.flutterwave.com/docs/collections-inflow/payment-methods), [Ghana mobile-money flow](https://flutterwavedoc.readme.io/docs/ghana), [Flutterwave webhook verification](https://developer.flutterwave.com/docs/webhooks).

### WhatsApp Business messaging

The WhatsApp Business Messaging Policy states that businesses may initiate conversations on the Business Platform using approved message templates, and free-form replies are constrained by the 24-hour customer-service window. Meta's policy education materials also emphasise opt-in, relevant communications, opt-out handling and the use of official business solutions.

Implication for SIDON: lead discovery does not authorize messaging. Every outbound channel needs explicit source and contact provenance, lawful basis/consent where required, channel policy checks, template/window validation, opt-out suppression, frequency controls and auditable delivery outcomes. WhatsApp must be integrated through official APIs and approved provider flows.

- Sources: [WhatsApp Business Messaging Policy](https://whatsappbusiness.com/policy/), [Meta WhatsApp policy education](https://www.secure.facebook.com/business/learn/lessons/whatsapp-business-policy-compliance).

## 5. Risks and unresolved research

- Product websites may change features, prices and positioning. Capture dated evidence and verify hands-on where possible.
- The Polsia search results surfaced different product narratives under the same name; resolve the product identity before a detailed comparison.
- Competitor feature pages do not establish quality, user retention, profitability or reliability.
- Tauri mobile plugin support varies by capability; native background execution must be tested on real Android devices.
- Next.js static export excludes server-dependent features. Do not mix backend authority into a native frontend build.
- A durable workflow engine introduces operational complexity and must be compared against a simpler application-owned option.
- Database row-level security is not a substitute for full tenant threat modelling.
- WhatsApp rules and provider pricing can change; check current policy before implementation and before each release.
- Payment provider coverage, merchant onboarding, settlement and refunds need market/account-level validation.

## 6. Next research tasks

1. Build a feature-level competitor matrix from primary sources and product walkthroughs.
2. Conduct user interviews or structured discovery with at least one representative from each priority persona.
3. Compare Next.js + Tauri against the current React/Vite + Tauri implementation with a concrete shared-client build spike.
4. Compare Tauri Android native capabilities and background limits on a real device.
5. Compare workflow engine candidates against SIDON's approval, timer, retry, cancellation and recovery requirements.
6. Research public signup, authentication, tenant isolation and support/abuse controls.
7. Confirm Ghana payment and messaging integration requirements, provider eligibility and relevant legal obligations.
8. Define the first pilot segment based on evidence, not convenience alone.
