# Venture-scoped project registry foundation

**Date:** 2026-12-14  
**Status:** Implemented in the current feature branch; tests authored but not executed.

## Added

- Versioned runtime database migration 24 creates `projects` and append-only `project_events`.
- Project identity is UUID-based and bound to an existing organization/venture pair with a composite foreign key.
- Project slugs are unique within a venture, so different ventures may use the same slug.
- Project identity, venture scope, creator and creation time cannot be changed; project rows cannot be deleted.
- Project creation records an immutable `created` event.
- Runtime commands `projects.create` and `projects.list` validate strict contracts and require current venture membership plus project permissions.
- Role permissions: owners, administrators and managers can manage projects; members and guests can read projects.
- Tauri exposes `create_project` and `list_projects` bridge commands.

## Tests authored

- Project creation and scope binding.
- Immutable project identity and append-only history.
- Duplicate slug rejection within a venture and reuse across separate ventures.
- Unauthorized project creation/discovery denied.
- Runtime protocol create/list/duplicate handling.
- Database migration version and project tables.

## Still deliberately absent

There is no native folder picker or trusted local repository-root registration yet. A project record is metadata only; it does not imply that SIDON has permission to read any directory. No filesystem path is accepted from the renderer or an agent, and no repository-reading adapter is registered.

## Next

1. Add a native folder-selection interaction controlled by the desktop host.
2. Persist a private opaque root-registration ID mapped to a canonical local directory, bound to the project.
3. Ensure the path never becomes agent-controlled input or ordinary project metadata.
4. Implement bounded read-only traversal with symlink/path containment, regular-file checks, resource limits and evidence hashes.
5. Connect the read adapter to the existing policy/approval/lease/receipt broker and add security-focused integration tests.

## Verification

Source changes were reviewed after writing. Runtime tests, TypeScript typecheck and Rust compilation have not been executed in this environment. Keep PR #179 open and unmerged until those checks can be run.
