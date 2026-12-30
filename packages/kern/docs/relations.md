# Relations

## Resolve nested relations

Relate the tables in the schema, register both types in the graph, and declare the relation field in the GraphQL schema:

```ts
import * as r from "@kern-orm/graphql"
import { bindSchema, declareTable, defineSchema, many, one } from "kern-orm"
import * as t from "kern-orm/types"

const user = declareTable("user", {
  id: t.integer.primaryKey().hasDefault(),
  name: t.text,
})

const post = declareTable("post", {
  id: t.integer.primaryKey().hasDefault(),
  text: t.text,
  authorId: t.integer,
})

const schema = defineSchema({ user, post }).$relations({
  user: {
    posts: many(post, { from: "id", to: "authorId" }),
  },
  post: {
    author: one(user, { from: "authorId", to: "id" }),
  },
})

const db = bindSchema(schema, database)

const graph = r.graph({
  User: r.table(db.user),
  Post: r.table(db.post),
})
```

```gql
type User {
  id: Int!
  name: String!
  posts: [Post!]!
}

type Post {
  id: Int!
  text: String!
  author: User!
}

type Query {
  posts: [Post!]!
  user(id: Int!): User
}
```

Pass tables of a `Db` or of a schema to `r.table`, such as `db.user` or `schema.user`.

The graph loads a relation when the client selects its field, and resolves the related objects with the resolver of their type:

```gql
query posts_with_author {
  posts {
    id
    text
    author {
      name
    }
  }
}

query user_with_posts($id: Int!) {
  user(id: $id) {
    name
    posts {
      id
      text
    }
  }
}
```

The graph loads a root field with its nested relations in one SQL statement at any depth, also when it follows the same relations more than once, such as `posts { author { posts { author { name } } } }`.

Relations through a join table resolve the same way.

## Rename a relation field

When the GraphQL field has a different name than the relation, map it to the relation in `fields`:

```ts
const graph = r.graph({
  User: r.table(db.user, {
    fields: {
      id: true,
      name: true,
      articles: "posts",
    },
  }),
  Post: r.table(db.post),
})
```

To combine the new name with other options, pass the relation as `tableField` of `r.relation`:

```ts
articles: r.relation({ tableField: "posts", modify: query => query.orderBy({ id: "desc" }) })
```

See [Fields](./fields#choose-the-exposed-fields) for which other fields a type with `fields` resolves.

## Modify the related rows

To order or restrict the related rows, such as by the arguments of the relation field, pass `modify` to `r.relation`:

```gql
type User {
  id: Int!
  name: String!
  posts(newest_first: Boolean): [Post!]!
}
```

```ts
const graph = r.graph({
  User: r.table(db.user, {
    fields: {
      id: true,
      name: true,
      posts: r.relation({
        modify: (query, { tree }) => {
          return query.orderBy({ id: tree.args.newest_first ? "desc" : "asc" })
        },
      }),
    },
  }),
  Post: r.table(db.post),
})
```

`query` has the columns and relations of the related table, and `tree.args` holds the arguments of the relation field.

A client can select the relation under several aliases with different arguments, and each alias gets its own rows.

To resolve one of many related rows, such as the latest post, take it in `modify`; add `nullable` when the row may be missing:

```ts
latest_post: r.relation({
  tableField: "posts",
  modify: query => query.orderBy({ id: "desc" }).take().nullable(),
})
```

When `modify` of a type or of its relation filters a required relation, such as `author` above, the relation gives `null` for a row that does not match, so declare its GraphQL field nullable.

To reuse a modification, define a [helper](https://ilyasemenov.github.io/kern-orm/orm/queries/helpers) with `defineHelper` of kern-orm, and apply it with `use`:

```ts
import { defineHelper } from "kern-orm"

const takeLatest = defineHelper(db.post, (query, count: number) =>
  query.orderBy({ id: "desc" }).limit(count),
)

const graph = r.graph({
  User: r.table(db.user, {
    fields: {
      id: true,
      latest_posts: r.relation({
        tableField: "posts",
        modify: query => query.use(takeLatest, 5),
      }),
    },
  }),
  Post: r.table(db.post),
})
```

A plain function with a parameter of the type `typeof db.post` does not accept the query of a relation.

## Post-process the related value

To change the loaded related value before the response, pass `transform(value, instance, context)` to `r.relation`, as for [`r.field`](./fields#post-process-a-value):

```ts
const graph = r.graph<{ isAdmin: boolean }>({
  User: r.table(db.user),
  Post: r.table(db.post, {
    fields: {
      id: true,
      text: true,
      author: r.relation({
        transform: (author, _post, { context }) => (context.isAdmin ? author : null),
      }),
    },
  }),
})
```

Declare the field as nullable if `transform` can return `null`.

`value` is a list for a to-many relation, and an object for a to-one relation, or `null` if there is none.
When `modify` takes one of many rows, as for `latest_post` above, `value` is an object too, or `null` with `nullable`.
Its objects hold the fields that the client selected, whose own transforms have already run.
