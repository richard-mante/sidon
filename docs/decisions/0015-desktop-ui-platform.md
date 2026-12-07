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
- **Motion** for intentional page-level and spatial transitions where they improve orientation; use lightweight CSS transitions for primitive feedback and interaction. Animate UI is not a required dependency.
- **Hugeicons** as the single icon family, including Animate UI's Hugeicons registry.
- **Sora** remains the primary typeface.
- Preserve the existing desktop/runtime boundary and Tauri IPC contracts.

Use shadcn's **new-york** style with Radix primitives for broad component compatibility. The product's motion doctrine is governed by ADR 0017: motion must clarify state, focus and spatial transitions, respect reduced-motion preferences and remain performant. PR #59 removed the earlier Animate UI wrapper/provider approach; do not reintroduce that dependency without a measured need and a new review.

## Next.js position

Do not migrate the Tauri desktop to Next.js. Next.js is appropriate if SIDON later needs a server-rendered public website, hosted web console, or authenticated multi-user web product. Such a surface should be a separate client of the same runtime/API contracts, not a replacement for the local desktop shell.

## Adoption rules

1. Add components as needed; do not install the entire registry.
2. Keep generated component source in the repository and review it like application code.
3. Use Hugeicons only; do not introduce Lucide imports.
4. Use Motion for meaningful page/spatial transitions and lightweight CSS transitions for primitive interactions. Respect reduced-motion preferences and avoid decorative motion that slows operational work.
5. Keep the existing UI working while migrating one feature area at a time.
6. Do not combine the design-system migration with runtime, persistence or authorization changes.
7. Keep feature state and data access out of presentational components; move domain workflows into feature modules/hooks before replacing the monolithic screen.

## Implementation clarification\n\nThe original Animate UI adoption proposal was narrowed by PR #59. The current direction is not to depend on Animate UI wrappers/provider. Use the existing Motion integration selectively for page transitions and CSS transitions for simple primitive states. This ADR records the platform and styling baseline; ADR 0017 governs the broader visual experience.\n\n## Consequences

The desktop remains a fast local SPA with no extra web server. New components can be added incrementally. The current legacy CSS is retained during the migration and should be removed only as corresponding screens are migrated and visually verified.
