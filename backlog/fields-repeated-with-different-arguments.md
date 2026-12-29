# Fields repeated with different arguments

In all packages, a query that selects one field of an object under several aliases with different arguments breaks, while selections with the same arguments are merged and work.

On the schemas of `tests/main/filters.test.ts` of `packages/objection` and `packages/orchid`:

- `{ user(id: 1) { a: posts(filter: { id: 1 }) { id } b: posts(filter: { id: 2 }) { id } } }` returns no posts under both aliases in objection-graphql-resolver, which applies both filters to one relation, and fails with `table name "posts" specified more than once` in orchid-graphql;
- `{ user(id: 1) { a: posts_page(filter: { id: 1 }) { nodes { id } } b: posts_page(filter: { id: 2 }) { nodes { id } } } }` fails with `Paginator called for single result query.` in objection-graphql-resolver, and with `table name "posts_page" specified more than once` in orchid-graphql.

In @kern-orm/graphql, such a query of a relation or a page fails with an error that tells the reason, since kern-orm would give the rows of the last selection under every alias (`packages/kern/src/orm/orm.ts`).

Expected: each alias has the rows for its own arguments.

A field of `r.field` with `transform` that is repeated with different arguments is transformed once per selection, each time from the result of the previous one, in objection-graphql-resolver.
A field computed in SQL from its arguments gives the value of one of the selections under every alias in @kern-orm/graphql.

The cause: field resolvers load a value under the name of the GraphQL field, which all its aliases share (`packages/base/src/resolvers/relation.ts`, `packages/base/src/resolvers/page.ts`).
`getSelectedFields` in `packages/base/src/resolvers/resolve-tree.ts` merges only the selections with the same arguments.
For the same reason, repeating a field of `path` or the `nodes` of a page with different arguments throws an error there.

Documentation: "Currently broken" warning on the Relations, Pagination, and Filters pages of all packages.

Open:

- How GraphQL gets the value of each alias: its default field resolver reads the property named after the field, but calls it with the arguments and `info` when it is a function, which would change what `transform` callbacks and field resolvers of applications read from the object.
