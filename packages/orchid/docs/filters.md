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
  posts(filter: { author_id__in: [1, 2], text__contains: "news" }) {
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

Each key of a filter is a column, optionally followed by `__` and an operator of Orchid ORM's `where`:

- `column: value` matches the value, and `column: null` matches `NULL`;
- `column__not` matches any other value;
- `column__lt`, `column__lte`, `column__gt`, `column__gte` compare with the value;
- `column__in` matches any value of an array, and `column__notIn` matches any other value;
- `column__between` matches a value between the two of an array, inclusive;
- `column__contains`, `column__startsWith`, `column__endsWith` match text case-insensitively;
- `column__containsSensitive`, `column__startsWithSensitive`, `column__endsWithSensitive` match text case-sensitively.

Other [column operators](https://orchid-orm.netlify.app/guide/where#column-operators) that Orchid ORM accepts in the object form, such as `where({ tags: { has: "news" } })`, work too: `tags__has`.
The letter case of an operator does not matter: `column__notin` is the same as `column__notIn`.

The conditions of a filter combine with `AND`.
For `OR` conditions or conditions on columns of related tables, add a [named filter](#named-filters).

## Named filters

To let clients filter by a condition of your own, such as a search, pass `modifiers` to the type:

```ts
const graph = r.graph({
  Post: r.table(db.post, {
    modifiers: {
      search: (query, term: string) => query.where({ text: { contains: term } }),
    },
  }),
})
```

The client passes the value of the filter to the modifier:

```gql
query {
  posts(filter: { author_id: 1, search: "hello" }) {
    id
    text
  }
}
```

The client can send any JSON as the value, so do not pass the whole value to `query.where` as conditions, and do not insert it into raw SQL as text.

Name a modifier differently from the columns: a modifier replaces the column filter of the same name.

## Reuse a filter outside GraphQL

To apply a filter to a query of your own, such as to count the rows that a filtered list holds, use `filterQuery`:

```ts
import { filterQuery } from "orchid-graphql"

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
