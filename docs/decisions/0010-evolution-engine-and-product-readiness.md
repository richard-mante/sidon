# ADR 0010 — Evolution Engine and Evidence-Based Product Readiness

- **Status:** Accepted direction; implementation thresholds remain open
- **Date:** 2026-12-03
- **Decision owners:** Founder / SIDON project owner
- **Related:** [Evolution Engine](../intelligence-and-learning/evolution-engine.md), [Learning System](../intelligence-and-learning/learning-system.md), [Readiness Standard](../product/readiness-standard.md)

## Context

SIDON should learn continuously from work and improve its own capabilities. The founder also intends to use the private platform long enough to understand what works and what must change before offering a commercial version to other organizations.

## Decision

Create a dedicated Evolution Engine that observes outcomes, diagnoses limitations, researches alternatives, proposes improvements, experiments in isolation, benchmarks candidates, promotes validated changes through controlled release and supports rollback.

The engine may propose substantial component redesigns or rebuilds. Rebuilds must preserve data, audit, permissions, isolation, workflow durability and recovery. Agents cannot self-approve changes to trusted policy, identity, permissions, audit or security-critical production controls.

Commercial readiness is measured against an explicit evidence-based standard covering product usefulness, reliability, security, tenant isolation, performance/cost, customer operations and controlled release. The engine may collect evidence and identify gaps but cannot certify readiness by itself. The founder authorizes any commercial pilot or launch.

## Consequences

- Improvement proposals require baselines, evidence, tests, risk assessment and rollback plans.
- Experimental work occurs outside production.
- Skills, prompts, models, code and architecture are versioned.
- SaaS remains deferred until the private product is proven and the readiness gates pass.
