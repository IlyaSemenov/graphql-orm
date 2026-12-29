# orchid-graphql

A helper library to resolve GraphQL queries directly with [Orchid ORM](https://orchid-orm.netlify.app) tables and relations.

- Selects the columns and relations that the GraphQL query asks for, in a single SQL query.
- Resolves nested relations with Orchid ORM subqueries.
- Paginates root queries and to-many relations with a cursor.
- Filters queries with GraphQL arguments like `{ date: "2020-10-01", category__in: ["News", "Politics"] }`.
- Limits the exposed fields, restricts rows with query modifiers, and post-processes field values per viewer.

_For other ORMs, see `objection-graphql-resolver` for [Objection.js](https://vincit.github.io/objection.js/) and `@kern-orm/graphql` for [kern-orm](https://ilyasemenov.github.io/kern-orm/)._

See the [documentation](https://ilyasemenov.github.io/graphql-orm/orchid/).

## Install

```sh
npm i orchid-graphql orchid-orm postgres graphql
```

The resolver supports GraphQL.js 16 and 17.
The example below uses GraphQL.js 16 with Apollo Server and a GraphQL client:

```sh
npm i graphql@16 @apollo/server graphql-tag graphql-request
```

It connects to the PostgreSQL database at `DATABASE_URL` and creates a `post` table there.

## Minimal all-in-one example

Run the GraphQL server:

```ts
// Everything is put into a single file for demonstration purposes.
//
// In real projects, you will want to separate tables, typedefs,
// resolvers, and the server into their own modules.

import { env } from "node:process"

import type { ApolloServerOptions } from "@apollo/server"
import { ApolloServer } from "@apollo/server"
import { startStandaloneServer } from "@apollo/server/standalone"
import gql from "graphql-tag"
import * as r from "orchid-graphql"
import { createBaseTable } from "orchid-orm"
import { orchidORM } from "orchid-orm/postgres-js"

// Define database tables

const BaseTable = createBaseTable()

class PostTable extends BaseTable {
  readonly table = "post"
  columns = this.setColumns(t => ({
    id: t.identity().primaryKey(),
    text: t.text(),
  }))
}

const db = orchidORM(
  {
    databaseURL: env.DATABASE_URL,
    log: true,
  },
  {
    post: PostTable,
  },
)

await db.$query`
  create table post (
    id serial primary key,
    text text not null
  );
`

// Define GraphQL schema

const typeDefs = gql`
  type Post {
    id: Int!
    text: String!
  }

  type Mutation {
    create_post(text: String!): Post!
  }

  type Query {
    posts: [Post!]!
  }
`

// Map GraphQL types to table resolvers

const graph = r.graph({
  Post: r.table(db.post),
})

// Define resolvers

const resolvers: ApolloServerOptions<any>["resolvers"] = {
  Mutation: {
    async create_post(_parent, args, context, info) {
      const post = await db.post.create(args)
      return await graph.resolve(db.post.find(post.id), { context, info })
    },
  },
  Query: {
    async posts(_parent, _args, context, info) {
      return await graph.resolve(db.post, { context, info })
    },
  },
}

// Start GraphQL server

const server = new ApolloServer({ typeDefs, resolvers })
const { url } = await startStandaloneServer(server, {
  listen: { port: 4000 },
})
console.log(`Listening on ${url}`)
```

Query it with a GraphQL client:

```ts
import { GraphQLClient } from "graphql-request"
import gql from "graphql-tag"

const client = new GraphQLClient("http://127.0.0.1:4000")

await client.request(
  gql`
    mutation create_post($text: String!) {
      new_post: create_post(text: $text) {
        id
      }
    }
  `,
  { text: "Hello, world!" },
)

const { posts } = await client.request(gql`
  query {
    posts {
      id
      text
    }
  }
`)

console.log(posts)
```
