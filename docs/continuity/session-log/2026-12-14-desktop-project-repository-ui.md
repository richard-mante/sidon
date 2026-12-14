# Desktop project repository management

**Date:** 2026-12-14  
**Status:** Desktop project and native repository registration UI connected; repository reads and agent inspection are not implemented.

## Implemented

- Added a project/repository panel to the selected venture overview.
- The panel lists active projects using the existing authenticated `list_projects` command.
- Owners, administrators and managers with `project.manage` can create projects. Project slugs are generated from names and descriptions are optional.
- Users with `project.read` can view project metadata and registered repository folder display names.
- Users with `project.manage` can launch the native folder picker for an active project and revoke an existing registration.
- The UI calls only the scoped Tauri commands. It never accepts, displays, stores or transmits an absolute filesystem path.
- The renderer receives only opaque root IDs, project scope, display name, version and revocation state. The native host retains the canonical path in its private registry.
- Project and root lists are scoped to the selected venture. Archived projects are omitted from the normal project selector.

## Security and behavior notes

- The native commands independently enforce `project.read` or `project.manage`; UI permission checks are only presentation controls.
- Native registration revalidates permissions and active project status after the folder picker closes.
- Revocation is scoped to the exact organization, venture, project and root ID.
- The panel intentionally calls the native registration command rather than using a browser/renderer file picker.
- A successful folder registration means only that the folder is registered. It does not mean SIDON can read repository files or that an agent has been granted access.

## Remaining work

1. Implement the authenticated native-to-runtime reverse broker.
2. Implement descriptor-relative, read-only filesystem traversal with root/version binding, symlink containment, regular-file checks, resource limits and secret-aware redaction.
3. Bind the `repository.read` adapter to the existing run lease, authorization, approval, budget and invocation-receipt controls.
4. Add adversarial broker/reader tests and end-to-end desktop tests.
5. Verify Linux folder selection on Zorin and add native pickers/locking for other supported platforms.

## Verification boundary

This change was committed through GitHub's repository file API. No local dependency installation, TypeScript typecheck, desktop test, Rust build or manual GUI test was available in this environment. Do not treat this UI as proof that repository inspection works end to end.
