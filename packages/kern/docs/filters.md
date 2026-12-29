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

::: warning Currently broken
A query that selects a relation several times with different arguments fails, such as `user(id: 1) { a: posts(filter: { id: 1 }) { id } b: posts(filter: { id: 2 }) { id } }`.
Until it works, repeat the root field instead: `a: user(id: 1) { posts(filter: { id: 1 }) { id } } b: user(id: 1) { posts(filter: { id: 2 }) { id } }`.
:::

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
It does not apply `modify` of the type, so add the same restriction of rows to the query yourself.
