# Native project repository access boundary

**Date:** 2026-12-14  
**Status:** Partially implemented on `implementation/agent-run-leases`; repository reads remain disabled.

## Context

The native Tauri host supervises the Node runtime and owns host filesystem authority. The runtime has a private Unix socket for native-to-runtime requests, but no reverse native broker is connected yet. The native host now has a private project-root registry, a descriptor-relative single-file reader, a bounded protocol contract, and a composed single-file inspection pipeline that excludes sensitive paths, rejects binary/invalid UTF-8, and redacts common secrets before returning text. The runtime still has no repository-content capability.

A project ID is not filesystem authority. The renderer and agent must never be able to submit an arbitrary absolute path and thereby obtain local file access.

## Decision

Split repository access into two cooperating trust boundaries:

1. **Native host owns location authority.** A Rust-only folder-selection command obtains the founder's selection. Rust canonicalizes and validates the directory, creates an opaque root-registration ID, and persists the canonical path in a native-private registry. The renderer receives only the opaque ID and safe display metadata. Absolute paths never enter project metadata, agent prompts, tool payloads, or ordinary renderer state.
2. **Runtime owns agent governance.** The existing policy engine, project scope checks, run lease, approval, budget, idempotency receipt and version-pinned adapter registry remain authoritative. The repository.read adapter accepts only an opaque root ID, relative paths and bounded limits.
3. **Native host owns filesystem reads.** The runtime must not directly open arbitrary host paths. A narrow authenticated native file broker performs reads against a registered root. It accepts only root IDs and relative-path requests, revalidates registration/project binding and enforces path containment and safe-open rules. The broker returns bounded file bytes plus safe metadata; it never accepts shell commands or write operations.
4. **Evidence returns through the governed runtime.** The adapter hashes and redacts content, records structured evidence and provenance, and completes the existing invocation receipt lifecycle. No raw absolute path is returned.

## Required native/runtime channel

The current bridge is one-way from Tauri commands into the runtime. The repository reader therefore needs a dedicated reverse request channel rather than a direct filesystem call from Node. The protocol module now defines version 1, a 16 KiB maximum frame, a single `repository.read` operation, exact project/root/version/invocation fields, a bounded relative path and per-file limit, strict unknown-field rejection, and capability comparison. Its framing and validation tests are authored but not executed. The remaining transport requirements are:

- Create a private Unix-domain socket in the native app-data runtime directory with directory/socket permissions restricted to the current user.
- Generate a fresh random broker capability for each runtime process start and transfer it through an inherited file descriptor, not command-line arguments or renderer state.
- Authenticate every broker request with the capability and a protocol version. Reject malformed, oversized, unauthenticated and unknown operations.
- Expose only a fixed repository.read request/response contract. Do not add generic filesystem, shell, process, or path-resolution RPCs.
- Bind each request to the current root-registration ID, project ID, organization ID, venture ID, registration version, relative paths, limits and invocation identity.
- Keep the broker synchronous and bounded initially, or explicitly implement cancellation and request deadlines before allowing larger scans. Never leave unbounded reads waiting on a UI command.
- Close the channel and invalidate the capability whenever the runtime restarts or the native host shuts down.

The implementation must first prove that the Node runtime cannot connect to any other local service through this broker and cannot turn the broker into an arbitrary path oracle.

## Filesystem safety requirements

- Resolve and store a canonical directory at selection time; reject missing paths, non-directories and unsupported filesystem objects.
- Reject absolute request paths, empty paths, traversal segments, platform prefixes and alternate-separator traversal.
- Resolve symlinks and reject any target outside the registered canonical root. Prefer descriptor-relative traversal (openat/openat2 with no-follow/beneath constraints on Linux) to reduce TOCTOU exposure; use equivalent safe APIs on other supported platforms.
- Open regular files only. Reject devices, sockets, FIFOs and directories as file content.
- Revalidate root registration status/version and exact project/venture association on every read, not just at selection time.
- Enforce maximum depth, file count, per-file bytes, aggregate bytes, response bytes and elapsed time at both broker and adapter boundaries.
- Do not follow ignored or sensitive locations by default (including VCS internals, dependency trees, build output, environment files, private keys and credential stores). Apply secret detection/redaction before model context or durable evidence storage.
- Revocation increments registration version and prevents future reads. A running read must either finish under a bounded cancellation protocol or fail closed; no new read may start after revocation.
- The adapter remains read-only: no writes, shell, code execution, dependency installation, network access or implicit git operations.

## Invocation binding

The policy-authorized payload digest must cover at least:
- adapter reference and version;
- opaque root registration ID and registration version;
- project, organization and venture IDs;
- normalized relative paths and requested traversal mode;
- all resource limits and exclusion/redaction policy version.

Immediately before native dispatch, the runtime must revalidate the live run lease and current project/registration scope. Native broker requests must carry the exact authorization/receipt identity so that a stale or replayed request cannot be treated as a new authorized read. Replays return the existing receipt and never dispatch again.

## Implementation status and sequence

1. **Implemented, unverified:** Linux-native folder picker, private root registry, opaque scoped IDs, list/revoke operations and exact-project authorization.
2. **Implemented, unverified:** descriptor-relative single-file reader with no-follow traversal, root device/inode verification, regular-file-only reads and per-file bounds.
3. **Protocol contract implemented, unverified:** fixed versioned read request/response types, separate bounded request (16 KiB) and response (1.5 MiB) frames, strict JSON fields, 64-character hexadecimal capability validation, response/request identity binding, base64 shape checks and portable traversal rejection.
4. **Inspection pipeline implemented, unverified:** combines exact-root descriptor-relative reads with path exclusions, strict text decoding, secret redaction and per-file output bounds. It remains crate-private and is not exposed to agents.
4. **Outstanding:** start a private native Unix socket listener, pass a fresh broker capability to the runtime over a dedicated inherited descriptor, authenticate peer credentials, bind requests to live invocation receipts, and invalidate the channel on runtime restart.
5. **Partially implemented, unverified:** native inspection policy rejects sensitive path components, binary/invalid UTF-8 content and applies conservative line/PEM redaction. This is defence in depth only, not a complete secret detector or a substitute for broker/runtime authorization. **Outstanding:** invoke it from the broker, add stronger secret scanning, aggregate limits, cancellation/deadlines and durable evidence.
6. **Outstanding:** adversarial integration tests and reproducible Rust/TypeScript verification before enabling the founder workflow.

## Explicit non-goals

- No generic renderer filesystem plugin or generic dialog JavaScript API.
- No agent-supplied absolute paths.
- No default access to the SIDON checkout.
- No shell, write, execution or network capability.
- No claim that the repository inspector is implemented until native integration, runtime adapter and adversarial tests are complete.

## Verification

The picker, root registry, reader, protocol, conservative inspection-policy module and composed inspection pipeline are present in the implementation branch. Tests have been authored but not compiled or executed in this environment; no Rust build or test pass is claimed. The reverse socket broker and production runtime adapter do not exist yet. The inspection filter is heuristic and must not be treated as a complete secret detector. Repository content is not currently available to agents.
