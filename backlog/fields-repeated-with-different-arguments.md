# Fields repeated with different arguments

In both packages, a query that selects one field of an object under several aliases with different arguments breaks, while selections with the same arguments are merged and work.

On the schemas of `packages/objection/tests/main/filters.test.ts` and `packages/orchid/tests/main/filters.test.ts`:

- `{ user(id: 1) { a: posts(filter: { id: 1 }) { id } b: posts(filter: { id: 2 }) { id } } }` returns no posts under both aliases in objection-graphql-resolver, which applies both filters to one relation, and fails with `table name "posts" specified more than once` in orchid-graphql;
- `{ user(id: 1) { a: posts_page(filter: { id: 1 }) { nodes { id } } b: posts_page(filter: { id: 2 }) { nodes { id } } } }` fails with `Paginator called for single result query.` in objection-graphql-resolver, and with `table name "posts_page" specified more than once` in orchid-graphql.

Expected: each alias has the rows for its own arguments.

A field of `r.field` with `transform` that is repeated with different arguments is transformed once per selection, each time from the result of the previous one, in objection-graphql-resolver.

The cause: field resolvers load a value under the name of the GraphQL field, which all its aliases share (`packages/base/src/resolvers/relation.ts`, `packages/base/src/resolvers/page.ts`).
`getSelectedFields` in `packages/base/src/resolvers/resolve-tree.ts` merges only the selections with the same arguments.
For the same reason, repeating a field of `path` or the `nodes` of a page with different arguments throws an error there.

Documentation: "Currently broken" warning on the Relations, Pagination, and Filters pages of both packages.

Open:

- How GraphQL gets the value of each alias: its default field resolver reads the property named after the field, but calls it with the arguments and `info` when it is a function, which would change what `transform` callbacks and field resolvers of applications read from the object.
