# 2026-12-15 — Governed repository inventory adapter

## Completed

- PR #179 was squash-merged into `main` at `41ac105233f9dc4716f48788d4d0ca586e7f9252`. It was the only open SIDON pull request at the time.
- Added a distinct, strict `repository.inventory` native broker request. It is not implemented as a sentinel path and cannot carry file contents.
- Native broker now authenticates the runtime peer, validates inventory scope/capability/limits, authorizes before and after descriptor-relative traversal, rechecks root registration/version, and returns a bounded JSON list of relative paths plus truncation state.
- Added a dedicated runtime broker client method and a `repository.inventory@1.0.0` adapter.
- Added runtime authorization against the exact started receipt, adapter/version, approved root/limits payload, active agent lease, assignment allowlist, current policy, emergency stop and budget reservation.
- Extended the shared active-run guard to allow only the two explicit repository capabilities: `repository.read` and `repository.inventory`.
- Added protocol, adapter and lease-guard tests; updated repository-read test doubles; documented the inventory operation.

## Boundaries

- Inventory returns filtered relative paths only. It does not read file content. Every content read remains a separately approved `repository.read` invocation with exact approved paths.
- Inventory response is bounded to 1 MiB; request depth is at most 8 and file entries at most 5,000. The native traversal retains its 20,000 visited-entry ceiling.
- No renderer-facing filesystem enumeration command was added.
- The agent execution scheduler/worker loop is still not connected to `executeAgentToolInvocation`; the tools are registered and governed but not yet automatically scheduled by an end-to-end agent worker.

## Verification

- Tests were authored but not executed in this environment. No Rust build, TypeScript typecheck or test pass is claimed.
- Next verification should run the runtime test suite/typecheck and Linux Tauri Rust tests/build before merging this follow-up.
