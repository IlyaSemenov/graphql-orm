# @kern-orm/graphql

A helper library to resolve GraphQL queries directly with [kern-orm](https://ilyasemenov.github.io/kern-orm/) tables and relations.

- Loads each root field with the columns and relations that the GraphQL query asks for, in a single SQL statement.
- Resolves nested relations at any depth.
- Paginates root queries and to-many relations with a cursor.
- Filters queries with GraphQL arguments like `{ date: "2020-10-01", category__in: ["News", "Politics"] }`.
- Limits the exposed fields, restricts rows with query modifiers, and post-processes field values per viewer.

_For other ORMs, see `orchid-graphql` for [Orchid ORM](https://orchid-orm.netlify.app) and `objection-graphql-resolver` for [Objection.js](https://vincit.github.io/objection.js/)._

See the [documentation](https://ilyasemenov.github.io/graphql-orm/kern/).

## Install

```sh
npm i @kern-orm/graphql kern-orm postgres graphql
```

The package requires Node.js 24 or newer, or Bun 1.4 or newer, and supports GraphQL.js 16 and 17.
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
import * as r from "@kern-orm/graphql"
import gql from "graphql-tag"
import { bindSchema, createDatabase, declareTable, defineSchema } from "kern-orm"
import { postgresJsDriver } from "kern-orm/db/postgres-js"
import * as t from "kern-orm/types"
import postgres from "postgres"

// Define database tables

const post = declareTable("post", {
  id: t.integer.primaryKey().hasDefault(),
  text: t.text,
})

const database = createDatabase({
  driver: postgresJsDriver(postgres(env.DATABASE_URL!)),
  log: true,
})

const db = bindSchema(defineSchema({ post }), database)

await db.$script`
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
      const id = await db.post.insert(args).get("id")
      return await graph.resolve(db.post.find(id), { context, info })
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
