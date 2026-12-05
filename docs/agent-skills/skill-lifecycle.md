# Skill Lifecycle, Contracts and Evaluation

## Skill package
A published version contains metadata, instructions/reference assets, typed input/output schemas, preconditions, constraints, dependencies, quality criteria, evaluation suite, provenance/licensing and content digest. Runtime pins exact version and digest.

## Categories
- Core/shared: research method, critical thinking, planning, reporting and evidence evaluation.
- Specialist: React engineering, database optimization, UX research, security testing and financial analysis.
- Advanced: distributed-systems architecture, incident investigation, accessibility and performance analysis.

Categories describe capability breadth, not authority.

## Evaluation
Test representative tasks, edge cases, adversarial/untrusted inputs, safety constraints and regressions. Use domain-specific measures:
- Engineering: acceptance, defect escape, test effectiveness, rework, maintainability and complexity-adjusted cost/time.
- Research: factual accuracy, evidence quality, source reliability, completeness and uncertainty calibration.
- QA: detection, false positives/negatives, reproducibility and coverage.
- Operations: procedure adherence, recovery correctness and side-effect safety.

Reports include provenance, sample size, evaluator version, baseline, candidate results, failures and limitations. Thresholds are domain/risk-specific, not one universal score.

## Promotion and dependencies
Draft → Evaluated → Approved → Published. Independent and human review depend on risk. Promotion creates an immutable version; monitor and support rollback. Dependency changes trigger re-evaluation. A skill cannot smuggle executable code, credentials or broader tool access into its package.

Record source, author, license/rights, retrieval date, transformations and reviewer. Quarantine unclear rights, malicious instructions or untrusted executable content.
