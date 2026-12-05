# SIDON Agent Skills and Continuous Learning

This system defines agent capabilities and how they improve safely. It is integrated with, but distinct from, the Operating Framework.

## Separate concepts
- Skill: reusable capability/method, e.g. React debugging or evidence synthesis.
- Knowledge: retrievable information, e.g. product docs and sourced research.
- Procedure: approved operating sequence and gates, e.g. release SOP.
- Tool: executable integration, e.g. repository read or test runner.
- Permission: authority to invoke an action in a scope.
- Experience: provenance-linked record of prior work and outcomes.

A skill never grants permission. Tool availability never grants authority. Experience is evidence, not automatically trusted instruction.

## Agent capability profile
Bind identity and role to assigned skill versions, knowledge scopes, approved procedures, tool references, separate permission grants, operating limits, evaluation history and learning objectives. Profiles are versioned and scoped to organization/venture/project.

## Skill asset contract
Stable ID/name/description/domain/category; competencies/task classes; instructions/references/provenance/licensing; input/output contracts and preconditions; dependencies; restrictions; quality criteria and benchmark suite; author/reviewer/approval/version/change history.

Skills may be core/shared, specialist or advanced. Shared skills may be assigned to multiple agents. Venture-private knowledge stays scoped unless explicitly curated and authorized.

## Lifecycle
Discovered → Draft → Evaluated → Approved → Published → Monitored → Deprecated. Published versions are immutable. Agent-generated changes remain proposals until evaluated and approved.

## Learning cycle
Execute with pinned versions → capture experience → detect recurring failures/gaps → draft candidate improvement → evaluate against baseline and regression/safety cases → review/authorize → publish immutable version → monitor and rollback if needed.

Distinguish observations, hypotheses, candidates, evaluations, approvals, publications and measured outcomes. No silent self-modification.

## Shared learning and agent creation
Shared lessons require curation, removal of venture-specific data, provenance/rights checks and leakage review. SIDON may propose a specialist agent with a bounded role, skills, permissions request, budget and evaluation plan; it cannot activate unrestricted agents or self-grant permissions.

See [Agent profile](agent-profile.md), [Skill lifecycle](skill-lifecycle.md), [Learning system](learning-system.md) and [Operating Framework](../operating-framework/README.md).
