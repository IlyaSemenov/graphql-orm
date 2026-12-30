# Fields repeated with different arguments

In all packages, the following fields fail with an error when a query selects them several times with different arguments.

## Fields computed in SQL from their arguments

`{ user(id: 1) { a: posts_count(min_id: 1) b: posts_count(min_id: 5) } }` fails when `posts_count` is a function, or an `r.field` with `modify`, that reads `min_id` from `tree.args`.
Expected: each alias has the value for its own arguments.

The cause: the function selects its value under the name of the GraphQL field, so the query can hold only one.
`resolveSelection` in `packages/base/src/resolvers/repeated-fields.ts` therefore runs the function once, and rejects reading the arguments that differ.

Open, which way to select several values:

- The context of the function gets the name to select the value under, such as `query.select(user => ({ [as]: ... }))`.
  It works with every ORM, but existing functions must adopt it, and the graph must tell the functions that did not.
- The graph calls the function for each selection and renames the selected field.
  Existing functions work unchanged, but the ORM must be able to rename a field of a query, which kern-orm 1.1.0 has no public API for.

## Nodes of a page and fields of a path

Two kinds of queries fail, because `findSelectedField` in `packages/base/src/resolvers/resolve-tree.ts` expects one selection of each field on the way to the objects:

- `{ users { a: nodes(limit: 1) { id } b: nodes(limit: 2) { id } } }` of a page;
- `{ login { a: user(version: 1) { id } b: user(version: 2) { id } } }`, when the resolver of `login` calls `graph.resolve` with `path: ["user"]`.

Open: whether applications need them, and what `graph.resolve` with `path` would return for several selections.
