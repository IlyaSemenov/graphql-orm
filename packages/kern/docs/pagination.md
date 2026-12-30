# Pagination

The examples on this page use the `db.user` and `db.post` tables from [Relations](./relations).

## Paginate a list

Declare a page type with `nodes` and `cursor`, and a `cursor` argument on the list field:

```gql
type PostPage {
  nodes: [Post!]!
  cursor: String
}

type Query {
  posts(cursor: String): PostPage!
}
```

Resolve the field with `graph.resolvePage` and a cursor paginator:

```ts
const resolvers = {
  Query: {
    posts: async (_parent, _args, context, info) => {
      return await graph.resolvePage(db.post, r.cursor({ fields: ["-id"], take: 10 }), {
        context,
        info,
      })
    },
  },
}
```

Request the first page without `cursor`, then pass the `cursor` of each page to get the next one:

```gql
query posts($cursor: String) {
  posts(cursor: $cursor) {
    nodes {
      id
      text
    }
    cursor
  }
}
```

You can request just `cursor` to check for another page.
The last page returns `cursor: null`.
Do not register the page type in the graph: the graph resolves its `nodes` with the resolver of `Post`.

## Order the pages

List the columns that order the rows in `fields` of `r.cursor`, prefixing a column with `-` for descending order, and end it with a unique column, such as `id`, so that the pages neither repeat nor skip rows.
Alternatively, omit `fields` and order the query itself:

```ts
await graph.resolvePage(db.post.orderBy({ id: "desc" }), r.cursor({ take: 10 }), { context, info })
```

When the query already has an order, `fields` of `r.cursor` follow it, such as to break its ties.

With `fields`, `NULL` comes last in ascending order and first in descending order; for another placement, order the query itself, such as by `{ rating: "desc nulls last" }`.

Order the pages by columns rather than by computed values or values of related records.
Clients can read the values of these columns in the cursor, even when they do not select them, so see [Access Control](./access-control#mask-values-per-viewer) before ordering by a column that a viewer may not see.

## Let clients choose the page size

To let clients choose the page size, add a `take` argument to the paginated field, such as `posts(cursor: String, take: Int): PostPage!`, and set the largest size that they can request in `maxTake`:

```ts
const resolvers = {
  Query: {
    posts: async (_parent, _args, context, info) => {
      return await graph.resolvePage(
        db.post,
        r.cursor({ fields: ["-id"], take: 10, maxTake: 100 }),
        { context, info },
      )
    },
  },
}
```

A client that omits `take` gets a page of 10 posts, and a query with `take` above 100 or below 1 fails with an error.
`take` of `r.cursor` is 10 by default, or `maxTake` if it is smaller.

::: warning
Without `maxTake`, clients can request any number of rows in one page.
:::

Set `maxTake` in the same way for a [relation](#paginate-a-relation) whose field has a `take` argument.
It limits the page of each parent, so a query for 100 users with 100 posts each can still return 10,000 posts.

## Paginate a relation

To paginate a to-many relation, resolve its field with `r.page` and give it the page type and a `cursor` argument:

```gql
type User {
  id: Int!
  name: String!
  posts(cursor: String): PostPage!
}
```

```ts
const graph = r.graph({
  User: r.table(db.user, {
    fields: {
      id: true,
      name: true,
      posts: r.page(r.cursor({ fields: ["-id"], take: 10 })),
    },
  }),
  Post: r.table(db.post),
})
```

`r.page` takes the options of [`r.relation`](./relations) as its second argument, such as `tableField` to paginate a relation under another field name:

```ts
posts_page: r.page(r.cursor({ fields: ["-id"], take: 10 }), { tableField: "posts" })
```

[`transform`](./relations#post-process-the-related-value) of `r.page` receives the result of the paginator, which is an object with `nodes` and `cursor` for `r.cursor`.
Removing nodes there leaves the page shorter and its `cursor` unchanged; to restrict the rows before they are split into pages, use `modify`.

## Filter a page

To let clients [filter](./filters) a page, add a `filter` argument to the paginated field.
Set `filters: true` on `graph.resolvePage` for a root query or on `r.page` for a relation:

```ts
const graph = r.graph({
  User: r.table(db.user, {
    fields: {
      id: true,
      name: true,
      posts: r.page(r.cursor({ fields: ["-id"], take: 10 }), { filters: true }),
    },
  }),
  Post: r.table(db.post),
})

const resolvers = {
  Query: {
    posts: async (_parent, _args, context, info) => {
      return await graph.resolvePage(db.post, r.cursor({ fields: ["-id"], take: 10 }), {
        context,
        info,
        filters: true,
      })
    },
  },
}
```

The client passes the filter to the paginated field:

```gql
{
  posts(filter: { authorId: 1 }) {
    nodes {
      id
    }
    cursor
  }
}
```

To load the next page of a filtered list, pass the same filter along with the cursor.
