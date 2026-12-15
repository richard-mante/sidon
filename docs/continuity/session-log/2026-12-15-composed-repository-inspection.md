# Composed repository inspection pipeline

**Date:** 2026-12-15  
**Branch:** `implementation/agent-run-leases`

## Implemented

- Added `repository_inspection.rs`, a crate-private pipeline that composes exact-root descriptor-relative file reads with inspection policy.
- Rejects excluded paths before attempting filesystem access.
- Enforces a maximum per-file request of 256 KiB for model-bound text.
- Rejects binary and invalid UTF-8 content.
- Redacts common secret-bearing lines and PEM blocks before returning text.
- Returns only relative path, filtered text, source byte count and a redaction indicator; never returns an absolute path.
- Added tests for redaction-before-return, excluded path rejection, oversized file rejection and binary content rejection.
- Registered the module in the native crate.
- Updated architecture documentation.

## Not connected

The pipeline is not exposed as a Tauri command, socket endpoint or agent tool. It does not independently authorize a run. It must only be called after the runtime validates the exact project scope, active run lease, assignment tool grant, current policy, approval, budget reservation and durable invocation receipt.

## Remaining

- Private reverse Unix socket broker and peer authentication.
- Fresh broker capability transfer over a dedicated inherited descriptor.
- Runtime-side fixed read adapter and per-read lease/receipt/policy revalidation.
- Aggregate file/byte/time budgets and cancellation.
- Durable inspection evidence linked to invocation receipts.
- Rust and TypeScript test execution; no build or test pass is claimed.
- Agent repository reads remain disabled.
