# ADR 0015: Desktop UI Platform

- Status: Accepted
- Date: 2026-12-07

## Context

SIDON is a Linux-first Tauri desktop product. The current desktop is a Vite-powered React application hosted inside Tauri, with a separately supervised local runtime. The desktop does not require server-side rendering, server components, or a Next.js server process.

The current interface has accumulated a large application component and a large legacy stylesheet. Replacing the desktop framework while the runtime and product foundation are still being stabilized would add migration risk without solving a demonstrated requirement.

## Decision

Keep **Tauri 2 + React 19 + Vite + TypeScript** for the desktop.

Adopt the following UI foundation:

- **shadcn/ui** as the source-owned component system.
- **Tailwind CSS v4** through the official Vite plugin.
- **Animate UI** for intentional, accessible motion built on Motion.
- **Hugeicons** as the single icon family, including Animate UI's Hugeicons registry.
- **Sora** remains the primary typeface.
- Preserve the existing desktop/runtime boundary and Tauri IPC contracts.

Use shadcn's **new-york** style with Radix primitives for broad component compatibility. Animate UI supports Radix, Base UI and React Aria primitives; Radix is selected for the first component migration because it aligns with the shadcn new-york component set.

## Next.js position

Do not migrate the Tauri desktop to Next.js. Next.js is appropriate if SIDON later needs a server-rendered public website, hosted web console, or authenticated multi-user web product. Such a surface should be a separate client of the same runtime/API contracts, not a replacement for the local desktop shell.

## Adoption rules

1. Add components as needed; do not install the entire registry.
2. Keep generated component source in the repository and review it like application code.
3. Use Hugeicons only; do not introduce Lucide imports.
4. Use motion for meaningful state transitions, feedback and progressive disclosure. Respect reduced-motion preferences and avoid decorative motion that slows operational work.
5. Keep the existing UI working while migrating one feature area at a time.
6. Do not combine the design-system migration with runtime, persistence or authorization changes.
7. Keep feature state and data access out of presentational components; move domain workflows into feature modules/hooks before replacing the monolithic screen.

## Consequences

The desktop remains a fast local SPA with no extra web server. New components can be added incrementally. The current legacy CSS is retained during the migration and should be removed only as corresponding screens are migrated and visually verified.
