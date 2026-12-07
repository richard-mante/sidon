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
- Runtime integration tests for authentication, validation, idempotency, persistence, protocol-version rejection, malformed frames, launch-capability rotation, frame-size limits and multiple coalesced frames. GitHub Actions checks are configured; their latest observed runs failed without reporting executable steps or logs, so CI remains unverified.
- Sora font files are bundled locally; the app does not fetch its font from a third-party host.

## Requirements

- Zorin OS / Ubuntu-based Linux.
- Node.js 24 or newer.
- pnpm 12.26.0 (matches the root `packageManager` declaration and lockfile).
- Rust stable toolchain and Cargo.
- Tauri Linux development dependencies.

Install system packages:

```bash
sudo apt update
sudo apt install -y build-essential curl wget file pkg-config libxdo-dev libssl-dev librsvg2-dev libayatana-appindicator3-dev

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

Enable the repository-pinned pnpm version:

```bash
corepack enable
corepack prepare pnpm@12.26.0 --activate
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

The pnpm version should report `12.26.0`.

## Install and run the desktop app

From the repository root:

```bash
pnpm install --frozen-lockfile
pnpm dev
```

The first Tauri/Rust build may take several minutes. Keep the terminal open while testing.

**Important:** `pnpm dev` starts Vite and launches the Tauri desktop shell. The app must open in a standalone desktop window for native runtime features to work. `pnpm dev:ui` starts only the browser UI; it is useful for isolated visual work, but Tauri commands such as `invoke` are unavailable in an ordinary browser. Do not use the browser-only mode for Phase 0 acceptance.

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
- No local Linux build or test result is claimed yet. GitHub Actions' latest observed failures included no executable job steps or logs; CI and founder-machine verification remain outstanding.

Phase 0 acceptance is limited to desktop/runtime lifecycle, authenticated IPC, durable tasks and restart recovery. Agent orchestration and model calls remain out of scope.
