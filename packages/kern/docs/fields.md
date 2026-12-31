# Fields

The examples on this page use the `db.user` and `db.post` tables from [Relations](./relations).

## Choose the exposed fields

To expose only some fields of a type, list them in `fields`:

```ts
const graph = r.graph({
  User: r.table(db.user, {
    fields: {
      id: true,
      name: true,
      posts: true,
    },
  }),
  Post: r.table(db.post),
})
```

`true` resolves the field from the column or relation of the same name.
The graph rejects a query for any field that is not listed, such as a `password` column that the GraphQL schema declares.

Which fields a type resolves depends on its options:

- By default, a type without `fields` resolves every field of the GraphQL type from the column or relation of the same name.
- With `fields`, and without `allowAllFields: true`, the type resolves only the listed fields.
- With `allowAllFields: true` on the type or on the graph, the type resolves every field, and `fields` only overrides how the listed ones resolve.
  `allowAllFields: false` on a type restores its `fields` list under `allowAllFields: true` of the graph.

```ts
const graph = r.graph({
  User: r.table(db.user, {
    // Every field, with name overridden.
    allowAllFields: true,
    fields: { name: r.field({ transform: name => name.toUpperCase() }) },
  }),
  Post: r.table(db.post),
})
```

## Rename a field

When the GraphQL field has a different name than the column, map it to the key of the column in `declareTable`:

```ts
const graph = r.graph({
  Post: r.table(db.post, {
    fields: {
      id: true,
      body: "text",
      author_id: "authorId",
    },
  }),
})
```

If you declare the mapping separately, use `as const` to keep the names as literals.

To combine the new name with other options, pass the column as `tableField` of `r.field`:

```ts
body: r.field({ tableField: "text", transform: text => text.trim() })
```

## Compute a field in SQL

To compute a field in the database, pass a function that selects it under the name of the GraphQL field:

```ts
const graph = r.graph({
  User: r.table(db.user, {
    fields: {
      id: true,
      name: true,
      upper_name: query => query.select(user => ({ upper_name: user.name.upper() })),
      posts_count: query => query.select(user => ({ posts_count: user.posts.count() })),
    },
  }),
})
```

The function runs only when the client selects the field.
To convert the value in code, use [`transform`](#post-process-a-value) of `r.field` rather than `map` or `transform` of the query, after which the graph cannot select the other fields.

## Post-process a value

To change a selected value before the response, pass `transform(value, instance, context)` to `r.field`.
Combine it with `modify`, which selects the value instead of the column, to post-process a value computed in SQL:

```ts
const graph = r.graph({
  Post: r.table(db.post, {
    fields: {
      id: true,
      preview: r.field({
        // One character more than the preview shows, to tell whether the text is longer.
        modify: query => query.select(post => ({ preview: post.text.left(101) })),
        transform: preview => (preview.length > 100 ? preview.slice(0, 100) + "…" : preview),
      }),
    },
  }),
})
```

Write `modify` before `transform`, so that TypeScript knows the type of the value.
Write such fields inside `r.table` in `r.graph<Context>`, or inside the `defineTableResolver` that [`r.withContext<Context>()`](./resolving#type-the-context) returns: TypeScript then checks the names of columns and relations in `fields` and in the callbacks.
With `r.table<Context>`, it does not check them.

`transform` may return a promise.
Return a new value instead of changing the loaded one.
The `context` property of the third argument holds the GraphQL context.

`instance` is the object with the other columns, relations, and pages that the client selected.
When `transform` starts, the other fields still hold the loaded values, even if they have a `transform` of their own.
Transforms of the same object run concurrently, so another field may have changed by the time an awaited operation finishes.
Do not reveal in the result what the `transform` of another field hides, such as a relation.
The transforms of fields and tables have already run on the related objects, including the nodes of pages.
