# Relations

## Resolve nested relations

Declare the relation in the table, register both types in the graph, and declare the relation field in the GraphQL schema:

```ts
class UserTable extends BaseTable {
  readonly table = "user"

  columns = this.setColumns(t => ({
    id: t.identity().primaryKey(),
    name: t.text(),
  }))

  relations = {
    posts: this.hasMany(() => PostTable, {
      columns: ["id"],
      references: ["author_id"],
    }),
  }
}

class PostTable extends BaseTable {
  readonly table = "post"

  columns = this.setColumns(t => ({
    id: t.identity().primaryKey(),
    text: t.text(),
    author_id: t.integer(),
  }))

  relations = {
    author: this.belongsTo(() => UserTable, {
      required: true,
      columns: ["author_id"],
      references: ["id"],
    }),
  }
}

const db = orchidORM(
  { databaseURL: process.env.DATABASE_URL },
  { user: UserTable, post: PostTable },
)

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

The graph loads a relation with an Orchid ORM subquery when the client selects its field, and resolves the related objects with the resolver of their type:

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

A query can follow the same relations more than once:

```gql
query deep_nesting {
  posts {
    id
    author {
      name
      posts {
        id
        author {
          name
        }
      }
    }
  }
}
```

::: warning Currently broken
With orchid-orm 1.78.63, Orchid ORM fails on queries that traverse the same relations more times than above, such as `posts { author { posts { author { posts { id } } } } }` ([orchid-orm#939](https://github.com/romeerez/orchid-orm/issues/939)).
:::

Many-to-many relations resolve the same way.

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
articles: r.relation({ tableField: "posts", modify: query => query.order({ id: "DESC" }) })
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
          return query.order({ id: tree.args.newest_first ? "DESC" : "ASC" })
        },
      }),
    },
  }),
  Post: r.table(db.post),
})
```

`tree.args` holds the arguments of the relation field.

::: warning Currently broken
A query that selects a relation several times with different arguments fails, such as `user(id: 1) { a: posts(newest_first: true) { id } b: posts(newest_first: false) { id } }`.
Until it works, repeat the root field instead: `a: user(id: 1) { posts(newest_first: true) { id } } b: user(id: 1) { posts(newest_first: false) { id } }`.
:::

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

`value` is a list for a to-many relation, and an object for a to-one relation, or `undefined` if there is none.
Its objects hold the fields that the client selected, whose own transforms have already run.
