# Resolving Queries

The examples on this page use the `db.user` and `db.post` tables from [Relations](./relations).

## Resolve a list or a single object

Pass the query that selects the rows to `graph.resolve` and return its result:

```ts
const resolvers = {
  Query: {
    posts: async (_parent, _args, context, info) => {
      return await graph.resolve(db.post.orderBy("id"), { context, info })
    },
    user: async (_parent, { id }, context, info) => {
      return await graph.resolve(db.user.find(id).optional(), { context, info })
    },
  },
}
```

The graph keeps everything the query already has, such as conditions, order, and limits, and adds the columns and relations that the client selected.
A query of `find` rejects without the record, so add `optional` when the GraphQL field can be `null`.

For fields that return a count or a column value, return the kern-orm query directly from the resolver.

When TypeScript does not get the result type from the context, such as the return type of your resolver, pass it to `graph.resolve`:

```ts
const posts = await graph.resolve<Post[]>(db.post.orderBy("id"), { context, info })
```

Here `Post` is the type of the objects that your resolver returns, such as one generated from the GraphQL schema.
Pass `Post` for a query of `find`, `Post | undefined` for one with `optional`, and `Post | null` for one with `nullable`.
TypeScript checks that the type matches whether the query returns a list, a row, or an optional row, but not the fields of the type.

## Return the result of a mutation

Write the data first, then resolve a query that reads it back.
This example assumes that `create_post` takes `text` and `authorId`:

```ts
const resolvers = {
  Mutation: {
    async create_post(_parent, args, context, info) {
      const id = await db.post.insert(args).get("id")
      return await graph.resolve(db.post.find(id), { context, info })
    },
  },
}
```

## Resolve an object nested in the result

When a root field returns an object that only partly comes from the database, such as a login result with a token and the user, resolve the database part with `path`:

```gql
type LoginResult {
  token: String!
  user: User!
}

type Mutation {
  login(email: String!, password: String!): LoginResult!
}
```

```ts
const resolvers = {
  Mutation: {
    async login(_parent, args, context, info) {
      // Your own authentication.
      const { token, userId } = await authenticate(args)
      return {
        token,
        user: await graph.resolve(db.user.find(userId), {
          context,
          info,
          path: ["user"],
        }),
      }
    },
  },
}
```

`path` lists the GraphQL fields from the root field down to the object to resolve.
When the client does not select `user`, `graph.resolve` runs no query and returns `undefined`.

## Add your own resolver to a loaded field

In a GraphQL resolver of your own, read the value that the graph has loaded with `defaultFieldResolver` of GraphQL.js:

```ts
import { defaultFieldResolver } from "graphql"

const resolvers = {
  User: {
    posts: async (user, args, context, info) => {
      const posts = await defaultFieldResolver(user, args, context, info)
      return posts.slice(0, 3)
    },
  },
}
```

Do not read `user.posts` itself: it is not a list when the client selects the field several times with different arguments.

## Register the types

Register in `r.graph` every GraphQL type whose objects your tables load: the types of root queries, of relations, and of page `nodes`.
Do not register wrapper types that your own resolvers build, such as `LoginResult` above or the page types from [Pagination](./pagination).

## Type the context

Pass the type of your GraphQL context to `r.graph` to type `context` in the callbacks of the graph, such as `modify` and `transform`:

```ts
interface Context {
  userId?: number
  isAdmin?: boolean
}

const graph = r.graph<Context>({
  User: r.table(db.user),
  Post: r.table(db.post),
})
```

In the `transform` callback of `r.table`, use `transform(instance, { context })` to access that GraphQL context.

To define the resolvers for your GraphQL types in separate modules, bind the context type once with `r.withContext`.
Use the `defineTableResolver` and `createGraphResolver` that it returns instead of `r.table` and `r.graph`:

```ts
// context.ts
export const { defineTableResolver, createGraphResolver } = r.withContext<Context>()
```

```ts
// post.ts
import { defineTableResolver } from "./context"

export const Post = defineTableResolver(db.post, {
  fields: {
    id: true,
    author: true,
    text: r.field({
      // Anonymous viewers get only the beginning of the text.
      transform: (text, _post, { context }) => (context.userId ? text : text.slice(0, 100)),
    }),
  },
})
```

```ts
// graph.ts
import { createGraphResolver } from "./context"
import { Post } from "./post"
import { User } from "./user"

export const graph = createGraphResolver({ User, Post })
```
