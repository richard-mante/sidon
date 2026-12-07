# 2026-12-07 — Phase 0 toolchain and verification baseline

## Objective

Continue the founder-approved project plan by reconciling Phase 0 setup instructions, CI configuration and verification status before declaring the technical baseline complete.

## Findings

- Root `package.json` and `pnpm-lock.yaml` pin pnpm 12.26.0.
- The Phase 0 local guide and GitHub Actions workflow incorrectly used pnpm 10.12.1.
- The workflow used `--no-frozen-lockfile`, which allowed CI to mutate dependency resolution instead of validating the committed lockfile.
- The Tauri Linux dependency list omitted `pkg-config`, which is required by native Rust system-library discovery.
- `pnpm dev:ui` starts browser-only Vite; `pnpm dev` launches the Tauri desktop shell. Native invoke calls require the latter.
- The Phase 0 spike document still said Planned even though the implementation and test guide exist. Acceptance verification remains outstanding.
- The main branch had advanced after the first working branch was created; the PR branch was refreshed from current main before the final changes were reapplied.

## Changes

- Pinned CI to pnpm 12.26.0 and changed dependency installation to frozen-lockfile mode.
- Added `pkg-config` to CI and local Linux prerequisites.
- Clarified browser-only and native desktop commands in the test guide.
- Marked the Phase 0 spike implementation status accurately without claiming acceptance.
- Updated current-state, changelog and this session log.

## Verification

No application tests, builds, Rust checks or local Zorin OS commands were executed during this correction. Actions run `47737293868` for the final PR revision reports both jobs failed without steps or logs; it provides no source-execution evidence. Phase 0 remains blocked on actual founder-machine acceptance evidence and usable CI results.

## Branch and PR

- Branch: `fix/phase-0-toolchain-and-verification-guide`.
- Base commit: `597a7bc52b00c65ba16e8038d6ee0afa88ebce17`.
- PR: [#39 — Align Phase 0 toolchain and verification guidance](https://github.com/richard-mante/sidon/pull/39), squash-merged into `main` as `39ec6c1e92e41d8bc31a1dcbc0a8524fbb83107b`.
