# graphql-orm Agent Guide

## Overview

This monorepo contains helper libraries for resolving GraphQL queries through Objection.js and Orchid ORM.

Read the affected package's `README.md` and `docs/` completely before changing its public API, behavior, supported runtimes, or user documentation.

Read the relevant guide in [development/](development/README.md) before starting:

- [user-documentation.md](development/user-documentation.md) before changing user documentation.

Extend this guide only with stable, non-obvious conventions, architecture, contracts, workflows, and gotchas that most changes need; put those of one topic in a guide in development/, and list the guide in its index and above with the task that needs it.
Do not catalog files or restate information evident from their names and locations.

## Scope

- Keep shared ORM-independent logic in `packages/base`.
- Keep ORM-specific integrations in their respective `packages/objection` and `packages/orchid` packages.
- Keep production code inside each package's `src/` directory.
- Keep each package's `src/index.ts` limited to explicit public exports.
- Treat public package exports, supported Node.js versions, and ESM/CommonJS availability as public contracts.

## Documentation

- Write public README and JSDoc text for package users who do not know the implementation.
- Do not document obvious or implied defaults.
- Describe a default only when readers need it to make a decision or avoid surprising behavior.
- Use One Sentence Per Line for connected prose.
- Keep semantically connected explanations as prose paragraphs.
- Use lists for separate assertions instead of presenting them as prose paragraphs.

## Changesets

- Add changesets as [.changeset/README.md](.changeset/README.md) describes.

## Checks

- Run the affected package's `types` script when types or TypeScript configuration change; in the Orchid package, it also runs the type tests of its inferred public types.
- Run the affected package's `test` script when behavior changes.
- Run the affected package's `build` script when package exports, declarations, or supported runtimes change.
