# Package for kern-orm

A third public package that resolves GraphQL queries through [kern-orm](https://github.com/IlyaSemenov/kern-orm), after kern-orm reaches 1.0.

A prototype of the adapter over `packages/base` with kern-orm 0.51.0 and `@kern-orm/pagination` 0.1.6 resolved relations, also through a join table, filters with operators, and cursor pages of root queries and of relations under lists, each request in one SQL statement.
It needed no changes in kern-orm.

## Preliminary decisions

- Take the query of a table, such as `db.post`, in the table resolver: `query.table.name` gives the name of the table, and the keys of `query.context.relations` give its relations.
- Build pages with `paginateByCursor` of `@kern-orm/pagination`, whose result nests in the selection of a relation.
- Publish only ES modules for Node.js 24 or newer, as kern-orm does.
- Make kern-orm and `@kern-orm/pagination` peer dependencies, so that the application and the package share one copy of kern-orm.

## Changes in `packages/base`

- Add transforms to a query of kern-orm after all fields are selected, since its `select` throws after `map`.
  Keep the current order for Objection and Orchid ORM: with transforms moved to the end, a `runAfter` hook that a custom field resolver of Objection adds after calling `r.field({ transform })` receives the value before the transform, which can leak a masked value.
- Do not return a promise from the callback of `runAfterQuery` when the transform returns none: `map` and `transform` of kern-orm reject promises, and `packages/base` wraps every transform in an async function.

## Open questions

- The name: `@kern-orm/graphql` follows the rule of kern-orm for extensions that work only with its queries, and `kern-graphql` resembles `orchid-graphql`.
- Whether asynchronous transforms are supported, since the callbacks of kern-orm are synchronous.
- What `r.cursor({ fields })` does with a query that is already sorted: `orderBy` of kern-orm appends sort keys and has no counterpart that clears them, while orchid-graphql replaces the order.
- Whether `query.table` and `query.context.relations` stay public in kern-orm 1.0.
