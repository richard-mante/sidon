# Desktop Platform Research

**Research date:** 2026-12-03  
**Status:** Preliminary recommendation; Tauri 2 is a candidate, not yet an accepted ADR.

## Tauri 2 architecture

Tauri combines a native Rust host with a system WebView frontend. Its architecture exposes native capabilities through message passing and can package desktop applications for major desktop platforms. It is an application toolkit, not a virtual machine, lightweight kernel, or operating system.

Official documentation:
- Architecture: https://v2.tauri.app/concept/architecture/
- Capabilities and permissions: https://v2.tauri.app/security/capabilities/
- Plugin catalogue: https://v2.tauri.app/plugin/

## Relevant capabilities

The official plugin ecosystem includes filesystem, dialog, notification, global shortcut, HTTP, process, shell, SQL, store, secure storage, updater, window state, and other platform integrations. Plugin access is controlled by permissions and scopes.

Relevant documentation:
- SQL plugin: https://v2.tauri.app/plugin/sql/
- Updater: https://tauri.app/plugin/updater/
- Shell plugin security and scope: https://v2.tauri.app/reference/javascript/shell/

## Security implications

Tauri's capability model allows permissions to be assigned to windows/webviews and limits which commands are exposed. SIDON should use narrow capabilities and explicit scopes. Do not enable broad filesystem or shell permissions merely for developer convenience. Agent tool permissions must be enforced by SIDON's runtime as well as by the desktop host.

## Preliminary recommendation

Use Tauri 2 as the leading desktop-shell candidate because it provides a Rust-native host, a web-based UI surface, OS integration, and a permission model. Pair it with a separately supervised local runtime so agent jobs are not coupled to the window lifecycle.

This recommendation is not final. Validate:
- Linux-first development and packaging, then Windows and macOS.
- WebView behavior and rendering consistency across supported systems.
- Rust host maintenance and native plugin needs.
- Local IPC security and runtime supervision.
- App signing, update distribution, and rollback.
- Accessibility, keyboard navigation, and multi-window behavior.
- Memory and CPU overhead on modest hardware.

## Decision gate

Create a small technical spike before accepting Tauri:
1. Build a minimal shell with a React-based interface.
2. Start and supervise a local runtime process.
3. Establish authenticated local IPC.
4. Persist and migrate a local SQLite database.
5. Test notifications, file access, and updater permissions.
6. Package a Linux build and document dependencies.
7. Test recovery after forced app and runtime termination.

Record results in an ADR. Do not select the UI framework, database library, or agent framework solely because it integrates easily with the shell.
