# ADR 0020: Base UI and Animate UI as the desktop interaction layer

- **Status:** Accepted
- **Date:** 2026-12-07
- **Decision owners:** Founder
- **Context:** The founder explicitly prefers Base UI primitives over Radix UI, with Animate UI providing motion-enhanced interactions while SIDON owns its component source and visual treatment.
- **Decision:** Use `@base-ui/react` as the underlying desktop primitive system and `@animate-ui/react` Base UI entry points for supported animated primitives. Do not add or retain a parallel Radix primitive system.
- **Scope:** Alert dialogs, checkboxes, dialogs, menus, popovers, selects, sheets, switches, tabs and tooltips use Animate UI's Base UI-backed primitives. Scroll areas and separators use Base UI directly where Animate UI does not currently provide a corresponding primitive. Buttons, inputs, labels, tables and simple presentational components remain native React/HTML wrappers where no behavioral primitive is needed.
- **Styling:** Component wrappers and Tailwind classes remain source-owned by SIDON. Base UI supplies interaction, focus management, keyboard navigation and accessibility behavior; Animate UI supplies interruptible Motion-based transitions without dictating SIDON's visual design.
- **Motion:** Reduced-motion behavior is mandatory. Avoid stacking CSS entry/exit animations on top of Animate UI's Motion transitions. Keep the particle engine's own rendering and state transitions independent from component animation.
- **Consequences:** Existing app-facing wrapper names should remain stable where possible, but underlying APIs and state attributes must follow Base UI. Dialogs, menus, selectors and sheets require interaction tests after migration. The lockfile must remain reproducible with the repository's pinned pnpm version.
- **Revisit triggers:** Animate UI's Base UI adapter causes an accessibility or interaction regression, or upstream compatibility blocks supported React/Tauri versions.
