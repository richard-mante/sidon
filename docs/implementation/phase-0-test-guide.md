# Phase 0 — Local Test Guide

This is the first SIDON desktop/runtime vertical slice. It is a development build, not a distributable installer.

## Implemented in this implementation

- Tauri 2 Linux desktop shell with a React workspace.
- Native Rust host starts and supervises a separate Node.js runtime process.
- Private Unix-domain socket under the per-user application-data directory.
- A 256-bit per-launch capability delivered through an inherited private socket pair. The secret is not placed in command-line arguments or environment variables; only the inherited descriptor number is passed.
- Versioned, newline-delimited request/response protocol.
- SQLite task persistence, Zod input validation and idempotent task creation.
- Runtime restart and a diagnostic crash simulation to test persistence after process termination.
- Runtime integration tests for authentication, validation, idempotency, persistence, protocol-version rejection, malformed frames, launch-capability rotation, frame-size limits and multiple coalesced frames. The frame-size limit is intended to apply to each individual newline-delimited frame, not the total bytes in a socket read. GitHub Actions checks are configured but currently fail before runner assignment.
- Sora font files are bundled locally; the app does not fetch its font from a third-party host.

## Requirements

- Zorin OS / Ubuntu-based Linux.
- Node.js 24 or newer.
- pnpm 10.12.1.
- Rust stable toolchain and Cargo.
- Tauri Linux development dependencies.

Install system packages:

```bash
sudo apt update
sudo apt install -y build-essential curl wget file libxdo-dev libssl-dev librsvg2-dev libayatana-appindicator3-dev

# Zorin 17 / Ubuntu 22.04:
sudo apt install -y libwebkit2gtk-4.0-dev

# Zorin 18 / Ubuntu 24.04:
sudo apt install -y libwebkit2gtk-4.1-dev
```

If Node.js 24 is not installed, install it with nvm:

```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
source ~/.bashrc
nvm install 24
nvm use 24
```

Enable pnpm 10.12.1:

```bash
corepack enable
corepack prepare pnpm@10.12.1 --activate
```

If Rust is not installed:

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source "$HOME/.cargo/env"
rustup default stable
```

Confirm the toolchain:

```bash
node --version
pnpm --version
rustc --version
cargo --version
```

## Run

From the repository root:

```bash
pnpm install
pnpm dev
```

The first Tauri/Rust build may take several minutes. Keep the terminal open while testing.

## Verify the runtime

1. Wait for **Runtime connected**.
2. Create a task and confirm it appears in the queue.
3. Select **Restart runtime**. Confirm the task remains after reconnection.
4. Open **Show diagnostics**, then select **Simulate runtime crash**.
5. Confirm the runtime becomes unavailable.
6. Select **Restart runtime** and confirm the task remains.
7. Close and reopen the desktop app; confirm the task remains.

Automated checks:

```bash
pnpm test
pnpm typecheck
pnpm --filter @sidon/desktop build
cargo check --manifest-path native/tauri/src-tauri/Cargo.toml
```

## Explicit limitations

- The runtime is launched from checked-out TypeScript source using the local Node installation and tsx. Packaged sidecar distribution is not implemented.
- Tauri installer bundling is disabled until sidecar packaging, icons, signing and installer lifecycle are designed and tested.
- The workspace has one founder organization and one sandbox venture. Multi-venture administration is not implemented.
- Tasks persist but agents do not execute them yet.
- Socket directory/socket permissions and per-launch authentication are implemented. This is not a complete defense against a compromised process running as the same OS user.
- No local Linux build or test result is claimed yet. GitHub Actions jobs failed before runner assignment and no job logs were available; CI and founder-machine verification remain outstanding.

Phase 0 acceptance is limited to desktop/runtime lifecycle, authenticated IPC, durable tasks and restart recovery. Agent orchestration and model calls remain out of scope.
