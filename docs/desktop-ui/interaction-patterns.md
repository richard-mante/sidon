# SIDON Desktop UI Interaction Patterns

## Visual direction

Build a restrained, premium workspace rather than a generic AI dashboard:

- Dark neutral surfaces with a controlled violet accent.
- Clear type hierarchy, generous but efficient spacing and strong alignment.
- Minimal decorative effects; no ambient glow, orbit graphics or gratuitous gradients.
- Use borders, typography and spacing to establish hierarchy instead of nesting cards.
- Motion should communicate navigation, hierarchy and state, then get out of the way.

## Surface selection

| User intent | Surface |
|---|---|
| Create a task, venture, operation, SOP or identity | Full-viewport drawer |
| Edit a complex record | Full-viewport drawer |
| Review an SOP or inspect a task | Detail drawer |
| Reset credentials or confirm a consequential action | Dialog / alert dialog |
| Sign in or bootstrap founder identity | Dedicated page |
| Explore a domain with substantial independent information | Route |

## Task workspace

The `/work` route is the primary founder work queue. A task row opens a contextual record drawer. The initial task record is intentionally honest about its current lifecycle: it is persisted and queued, but is not presented as assigned or executing until those capabilities exist in the runtime.

## Component ownership

Shared, reusable primitives live in `src/components/ui`. Product navigation and layout live in `src/components/layout`. Feature-specific state, validation and data access belong in feature modules, not in generic UI primitives.

## Form behavior

- Every field has an accessible label.
- Validate user input with Zod before submission and preserve runtime validation.
- Keep submit and cancel actions consistently positioned.
- Disable actions only while a real operation is pending or required prerequisites are unavailable.
- Closing a drawer should not silently erase a draft.
- Report runtime failures in a visible, non-destructive status surface.

## Motion

Animate UI primitives provide consistent entry/exit transitions. Keep transitions short and interruptible, and respect reduced-motion preferences. Do not animate large layout shifts or use motion as decoration.
