# Page without nodes

In both packages, a page selected with only its cursor, such as `{ posts { cursor } }`, fails.
Expected: a continuation cursor when a next page exists, and `null` on the last page.

The cause: when `nodes` is not selected, `_resolveType` returns a promise that resolves to `undefined` instead of a query, and the paginator then paginates it (`packages/base/src/resolvers/graph.ts`).

Documentation: "Currently broken" warning on the Pagination pages of both packages.
