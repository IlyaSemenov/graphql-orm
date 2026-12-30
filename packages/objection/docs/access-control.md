# Access Control

The examples on this page use the `UserModel` and `PostModel` models from [Relations](./relations) and the typed context from [Resolving Queries](./resolving#type-the-context).
They also assume a `published` column of `post` and a nullable `email` column of `user`, declared in the GraphQL types as `published: Boolean!` and `email: String`.

## Hide fields

To keep a column, such as a password hash, out of every response, list the fields that clients may read in `fields`, and set `allowAllFields: false` on the type so that `allowAllFields: true` of the graph does not expose the rest:

```ts
const graph = r.graph<Context>(
  {
    User: r.model(UserModel, {
      allowAllFields: false,
      fields: { id: true, name: true, posts: true },
    }),
    Post: r.model(PostModel),
  },
  { allowAllFields: true },
)
```

See [Fields](./fields#choose-the-exposed-fields) for how `fields` and `allowAllFields` combine.

## Restrict rows

To restrict which rows a viewer gets, such as only published posts for anonymous viewers, pass `modify` to the type:

```ts
const graph = r.graph<Context>({
  User: r.model(UserModel),
  Post: r.model(PostModel, {
    modify: (query, { context }) => {
      return context.userId ? query : query.where("published", true)
    },
  }),
})
```

`modify` applies to every query of the type: its root queries and each relation that loads it, such as `user { posts }`.

## Mask values per viewer

To return a value only to viewers allowed to see it, pass `transform` to its field and decide from the context:

```ts
const graph = r.graph<Context>({
  User: r.model(UserModel, {
    fields: {
      id: true,
      name: true,
      email: r.field({
        transform: (email, _user, { context }) => (context.isAdmin ? email : null),
      }),
    },
  }),
  Post: r.model(PostModel),
})
```

This check uses only the viewer's context.
If a check also needs a column of the row, select that column explicitly.

A [filter](./filters) by the column would reveal the original value, so [limit filters](#limit-filters) too.

## Limit filters

Clients can infer hidden values by observing which rows match a [filter](./filters).
If the type has columns that are not public, list the exposed fields in `fields`, and set `restrictFilters: true` so that filters accept only them:

```ts
const graph = r.graph<Context>(
  {
    User: r.model(UserModel, {
      fields: { id: true, name: true, posts: true },
    }),
    Post: r.model(PostModel),
  },
  { restrictFilters: true },
)
```

If the graph has `allowAllFields: true`, also set `allowAllFields: false` on the type.

Unless you allow them with `extraFilterColumns` or named filters, a restricted filter rejects the columns missing from `fields` and the fields with `transform`.
A restricted filter still accepts every column of a type without `fields` or with `allowAllFields: true`, such as `Post` above, including the columns that the GraphQL type does not declare: enable filters on such types only when all their columns are public.
If a query joins other tables, these filters can also reference their columns.

See [Restrict the accepted keys](./filters#restrict-the-accepted-keys) for the keys that remain available and how to allow others.
[`filterQuery`](./filters#reuse-a-filter-outside-graphql) needs a restriction of its own.

A filter with an invalid value can fail in the database, and the message of this error contains the SQL query with the names of tables and columns.
Hide such errors from clients in the error handling of your GraphQL server.
