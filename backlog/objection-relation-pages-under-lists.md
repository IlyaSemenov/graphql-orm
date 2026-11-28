# Objection relation pages under lists

In objection-graphql-resolver, a relation paginated with `r.page` is correct under a single parent, such as `user(id: 1) { posts { nodes { id } } }`, but under a list of parents every parent gets the same page, which mixes the related rows of all parents.

For `{ user(id: 1) { posts { nodes { section { name posts { nodes { section { name } } } } } } } }` on the schema of `packages/objection/tests/main/nested-pagination.test.ts`, the page of the News section contains a post of the Editorial section, and both sections get one page; the snapshot of that test records this wrong result.
Expected: each section gets the first page of its own posts.

The cause: `modifySubqueryPagination` saves the result of the whole `withGraphFetched` subquery, for all parents, into one context, and `finishQueryPagination` assigns it to every instance (`packages/objection/src/orm/orm.ts`).
orchid-graphql paginates each parent separately and is not affected.

Documentation: "Currently broken" warning on the Pagination page of objection-graphql-resolver.
