# Filters on pages

In both packages, the `filter` argument of a paginated field is ignored: with filters enabled, `user(id: 1) { posts(filter: { id: 2 }) { nodes { id } } }` returns the posts unfiltered, and so does a root page resolved with `graph.resolvePage(..., { filters: true })`.
Expected: the page holds only the rows that match the filter.

The cause: the type resolver receives the resolve tree of `nodes`, whose arguments have no `filter` (`packages/base/src/resolvers/graph.ts`, `_resolvePage`), and `r.page` passes only `tableField` and `modify` of its options (`packages/base/src/resolvers/page.ts`), dropping `filters`.

Documentation: "Currently broken" warning on the Pagination pages of both packages, with the workaround of filtering the query before `resolvePage` or in `modify` of `r.page`.
