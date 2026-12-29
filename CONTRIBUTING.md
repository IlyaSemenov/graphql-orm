# Contributing to graphql-orm

This guide covers working on the packages; their [documentation](https://ilyasemenov.github.io/graphql-orm/) covers using them.

## Setup

Install the tools of `mise.toml` with [mise](https://mise.jdx.dev), then the dependencies:

```sh
mise install
bun install
```

Run a script below with `bun run <script>`.
In the root directory, it covers all packages; in the directory of a public package, such as `packages/orchid`, only that package.

The tests of `packages/orchid` and `packages/kern` need a PostgreSQL database at `DATABASE_URL`; the tests of `packages/objection` use in-memory SQLite.

## Scripts

- `test`: runs the tests.
- `types`: type-checks the sources and the tests.
- `lint`: lints and formats the code of the whole repository, fixing what it can; run it in the root directory.
- `build`: builds the public packages into their `dist/`.
- `test:package`: builds the public packages and tests each as a consumer installs it.
- `docs:build`: builds the documentation sites into `docs/.vitepress/dist/`; run it in the root directory, because the build of the root site empties the output of the packages' sites.
- `docs:dev`: serves the documentation site of a public package and reloads it on changes; run it in the directory of the package.

## Documentation

- [Agent instructions](AGENTS.md): rules for code, documentation, and checks that every change follows.
- Conventions:
  - [Documentation](contributing/conventions/documentation.md): where to record knowledge, and how to write each kind of document.
  - [User documentation](contributing/conventions/documentation/user-documentation.md): how to write the documentation of the packages for their users.
  - [Testing](contributing/conventions/testing.md): where to place tests and how to write them.
  - [Supported versions](contributing/conventions/supported-versions.md): how to change the supported versions of TypeScript, Node.js, and the peer dependencies.
- [Decisions](contributing/decisions.md): trade-offs between designs, to weigh before proposing another design.
- Development:
  - [Publishing the documentation site](contributing/development/publishing-docs.md): when the site is published, and how to publish it between releases.
- [Backlog](backlog.md): work to do, ideas, and questions to research.
- [Changesets](.changeset/README.md): how to describe a user-visible change for its release.
