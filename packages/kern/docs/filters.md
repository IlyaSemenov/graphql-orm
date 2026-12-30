# Filters

The examples on this page use the `db.user` and `db.post` tables from [Relations](./relations).

## Filter a list

Declare a `Filter` scalar and a `filter` argument on the list field:

```gql
scalar Filter

type Query {
  posts(filter: Filter): [Post!]!
}
```

Filters are disabled by default; enable them in the options of `graph.resolve`:

```ts
const resolvers = {
  Query: {
    posts: async (_parent, _args, context, info) => {
      return await graph.resolve(db.post, { context, info, filters: true })
    },
  },
}
```

The client passes conditions as an object:

```gql
query {
  posts(filter: { authorId__in: [1, 2], text__icontains: "news" }) {
    id
    text
  }
}
```

## Filter a relation

To let clients filter the rows of one relation, pass `filters: true` to its `r.relation`, and add a `filter` argument to the relation field:

```gql
type User {
  id: Int!
  name: String!
  posts(filter: Filter): [Post!]!
}
```

```ts
const graph = r.graph({
  User: r.table(db.user, {
    fields: {
      id: true,
      name: true,
      posts: r.relation({ filters: true }),
    },
  }),
  Post: r.table(db.post),
})
```

To enable filters wherever the graph loads a type, set `allowAllFilters: true` on the type: on `Post`, it enables filters on the root lists of posts and on every relation that loads posts, such as `user { posts }`.
To enable them for every type, set `allowAllFilters: true` on the graph:

```ts
const graph = r.graph(
  {
    User: r.table(db.user),
    Post: r.table(db.post),
  },
  { allowAllFilters: true },
)
```

To disable filters for one type under `allowAllFilters: true` of the graph, set `allowAllFilters: false` on the type and do not pass `filters: true` to its root queries and relations.
For paginated fields, see [Pagination](./pagination#filter-a-page).

## Conditions

Each key of a filter is a column of the table by its key in `declareTable`, optionally followed by `__` and an operator:

- `column: value` or `column__eq: value` matches the value, and `null` as the value matches `NULL`;
- `column__ne` matches any other value but not `NULL`, and `column__ne: null` matches all but `NULL`;
- `column__lt`, `column__lte`, `column__gt`, `column__gte` compare with the value;
- `column__in` matches any value of an array;
- `column__between` matches a value between the two of an array, inclusive;
- `column__contains`, `column__startsWith`, `column__endsWith` match a part of the text, and `column__icontains`, `column__istartsWith`, `column__iendsWith` do so ignoring case;
- `column__contains` on a `jsonb` column matches JSON that contains the value;
- `column__like`, `column__ilike` match a pattern with the wildcards `%` and `_`.

Apart from `null` in `column__eq` and `column__ne`, they work as the [operators](https://ilyasemenov.github.io/kern-orm/orm/queries/operators) of kern-orm with the same names, on columns whose types have them.
The letter case of an operator does not matter: `column__startswith` is the same as `column__startsWith`.

The conditions of a filter combine with `AND`.

## Restrict the accepted keys

By default, a filter can reference every column of the table, even if the type does not expose it, and clients can infer hidden values by observing which rows match.
To let clients filter only by the [fields](./fields#choose-the-exposed-fields) of the type, set `restrictFilters: true` on the graph:

```ts
const graph = r.graph(
  {
    User: r.table(db.user),
    Post: r.table(db.post, {
      fields: {
        id: true,
        body: "text",
      },
    }),
  },
  { restrictFilters: true },
)
```

The filters of `Post` accept only `id`, `body`, and [named filters](#named-filters).
A renamed field is available by its GraphQL name: `body__in`, not `text__in`.
To choose the behavior for one type, set `restrictFilters` on the type.

Restricted filters exclude the following fields:

- fields computed by a function or by `modify` of `r.field`;
- fields with `transform`, since a filter would reveal the values that `transform` [masks](./access-control#mask-values-per-viewer);
- relations.

To let clients filter by such a field, add a named filter with its name.

To let clients filter by a column that `fields` does not expose, or by the original values of a column whose field has `transform`, add the column to `extraFilterColumns`:

```ts
r.table(db.post, {
  restrictFilters: true,
  fields: { id: true, body: "text" },
  extraFilterColumns: ["authorId"],
})
```

The keys depend on the options of the type rather than on the GraphQL schema: list in `fields` only what clients may read.
A type without `fields`, or with `allowAllFields: true`, resolves every column, so its restricted filters accept every column too, along with the GraphQL names of renamed fields.
`allowAllFields` of the type takes precedence over that of the graph.
When a renamed field has the name of another column, the key refers to the field, unless `extraFilterColumns` lists the column.

## Named filters

To let clients filter by a condition of your own, such as a search, pass `modifiers` to the type:

```ts
const graph = r.graph({
  Post: r.table(db.post, {
    modifiers: {
      search: (query, term: string) => query.where(post => post.text.icontains(term)),
    },
  }),
})
```

The client passes the value of the filter to the modifier:

```gql
query {
  posts(filter: { authorId: 1, search: "hello" }) {
    id
    text
  }
}
```

The client can send any JSON as the value, so do not pass the whole value to `query.where` as conditions, which could also read related records.

Name a modifier differently from the columns: a modifier replaces the column filter of the same name.

Use a named filter for a condition on related records too, such as `query.where(post => post.author.where({ name }).exists())`: the keys of a filter name only the columns of the table itself.

## Reuse a filter outside GraphQL

To apply a filter to a query of your own, such as to count the rows that a filtered list holds, use `filterQuery`:

```ts
import { filterQuery } from "@kern-orm/graphql"

const resolvers = {
  Query: {
    posts_count: async (_parent, { filter }) => {
      return await filterQuery(db.post, filter).count()
    },
  },
}
```

To apply named filters, pass them as `modifiers` in the third argument of `filterQuery`, along with `context` for them.

By default, `filterQuery` accepts every column of the table, regardless of the `restrictFilters` setting of the graph.
To restrict the accepted keys, pass them as `fields`, with `true` for a column of the same name:

```ts
filterQuery(db.post, filter, { fields: { id: true, body: "text" } })
```

`filterQuery` does not apply `modify` of the type, so add the same restriction of rows to the query yourself.
