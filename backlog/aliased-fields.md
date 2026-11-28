# Aliased fields

In both packages, a client alias of a field that the graph looks up by name breaks resolution:

- `{ page { items: nodes { id } cursor } }` fails; expected: the page with its nodes under `items`;
- `mutation { login(id: 1) { member: user { id } } }`, with `LoginResult.user: User!` resolved by `graph.resolve(..., { path: ["user"] })`, skips loading the user, so GraphQL returns a non-null field error; expected: the user under `member`.

The cause: `_resolveType` looks up each `path` segment, including the paginator's `["nodes"]`, by its key in the resolve tree, which `graphql-parse-resolve-info` keys by the alias (`packages/base/src/resolvers/graph.ts`).

Documentation: "Currently broken" warning on the Resolving Queries and Pagination pages of both packages.
