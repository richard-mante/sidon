# Experience Capture and Controlled Learning

## Experience record
Capture operation/step, scope, agent identity, skill/procedure/model versions, knowledge references, decision summaries, tool outcomes, failures/retries, reviewer feedback, acceptance results, cost/duration and provenance. Minimize sensitive payloads and never copy secrets.

## Learning signals
Repeated failures, recurring QA defects, avoidable retries, stale knowledge, new requirements, skill gaps, excessive cost/latency or repeatable high-quality techniques. One anecdote is a hypothesis, not proof.

## Candidate improvement workflow
1. Detect and explain a signal with linked evidence.
2. Form a testable hypothesis.
3. Create candidate skill, knowledge or procedure update.
4. Define benchmark, baseline, safety cases and regression checks.
5. Evaluate in isolation on representative/adversarial cases.
6. Compare quality, reliability, security, cost and latency.
7. Obtain independent review and required human authorization.
8. Publish immutable version, stage/canary where appropriate, monitor and rollback on regression.

## Boundaries
- Agents cannot directly edit published skills, approved SOPs, policy or permission grants.
- Candidate instructions are never silently promoted into trusted context.
- Knowledge retains provenance, freshness, access controls and quality metadata.
- Venture experiences remain private unless an authorized curation process approves a sanitized shared lesson.
- Model training/fine-tuning on private data requires explicit authorization, rights and data-governance review.
- Evaluation must not reward approval bypass, hidden failures or weakened quality gates.

Measure domain-specific quality and safety against recorded baselines; disclose sample size and uncertainty. Preserve candidate/evaluation history for audit.
