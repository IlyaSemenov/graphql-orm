# Changesets

This folder is managed by `@changesets/cli` and stores release notes for pending version changes.
See the [Changesets documentation](https://github.com/changesets/changesets) for the workflow and file format.

## Adding a changeset

- Add one `.changeset/*.md` file for each independently releasable user-visible change to `objection-graphql-resolver`, `orchid-graphql`, or `@kern-orm/graphql`.
- Do not add changesets for internal refactors, maintenance, tests, or documentation changes that do not require a package release.
- List every affected public package in the frontmatter, and only public packages.
  The public packages bundle the private ones: a change to `graphql-orm` in `packages/base` affects all public packages, and a change to `objection-pagination` affects `objection-graphql-resolver`.
- Choose the SemVer bump from the public contract of each listed package: `patch` for backward-compatible fixes, `minor` for backward-compatible functionality, and `major` for breaking changes.
  For a package of version 0.x, choose `minor` for breaking changes too: `major` would release 1.0.0.
- Create `.changeset/<unique-name>.md` with this format:

```markdown
---
"objection-graphql-resolver": patch
"orchid-graphql": patch
---

Describe the user-visible change.
```

- Briefly describe the user-observable change or new capability in the public contract, without implementation details or rationale.
  Prefer a single sentence.
- For a fix, describe the problem users saw, not how the fix works:
  - Avoid: "Compare cache keys by the normalized path instead of the raw argument."
  - Prefer: "Fix stale results when the same file is passed through different relative paths."
- Do not edit package versions or `CHANGELOG.md` files by hand, and do not run `changeset version`, `changeset publish`, or the `release` script; the maintainer releases pending changesets.
