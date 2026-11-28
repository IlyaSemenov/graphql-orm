# Aliased fields

In both packages, a client alias of a field that the graph looks up by name breaks resolution:

- `{ page { items: nodes { id } cursor } }` fails; expected: the page with its nodes under `items`;
- `mutation { login(id: 1) { member: user { id } } }`, with `LoginResult.user: User!` resolved by `graph.resolve(..., { path: ["user"] })`, skips loading the user, so GraphQL returns a non-null field error; expected: the user under `member`.

The resolve tree is keyed by response alias.
Root paths use these keys, and pagination rejects an aliased node selection (`packages/base/src/resolvers/resolve-tree.ts`).

Documentation: "Currently broken" warning on the Resolving Queries and Pagination pages of both packages.
