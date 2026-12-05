# Quality Assurance and Evidence

QA is distinct from the executor's confidence score.

## Acceptance criteria
Criteria should be written before execution. Each is specific, testable, linked to an objective/step, assigned a verification method and evidence type, marked mandatory/advisory and given severity if unmet.

## Verification modes
- Automated: schema validation, tests, static analysis, policy checks and reproducible commands.
- Independent agent review: separate execution identity with access to necessary evidence.
- Human review: reserved decisions, consequential side effects and defined high-risk cases.
- External confirmation: provider receipts, deployment health or authoritative source evidence.

## Evidence
Record what was checked, by whom/what, against which version, when, result, evidence reference and limitations. Preserve failures and flaky results. A test not run is not_run, never passed.

## Defects
A failed criterion leads to correction, authorized exception, partial completion, hold, rejection or escalation. Waivers are explicit and scoped. An overall green status cannot conceal a failed mandatory criterion.

For required independent verification, the verifier is not the executor identity and receives the acceptance criteria and evidence, not merely the executor's conclusion.
