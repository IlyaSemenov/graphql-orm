import { expect } from "bun:test"

import * as r from "@kern-orm/graphql"
import { bindSchema, declareTable, defineSchema } from "kern-orm"
import * as t from "kern-orm/types"

import type { Resolvers } from "../setup"
import { createClient, database, test, useTestFixture } from "../setup"

const post = declareTable("post", {
  id: t.integer.primaryKey().hasDefault(),
  text: t.text,
})

const db = bindSchema(defineSchema({ post }), database)

useTestFixture(
  () => db.$script`
    create table post (
      id serial primary key,
      text text not null
    );
  `,
)

const typeDefs = `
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

const graph = r.graph({
  Post: r.table(db.post),
})

const resolvers: Resolvers = {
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

const client = createClient({ typeDefs, resolvers })

test("runs the README example", async () => {
  await client.request(
    `
      mutation create_post($text: String!) {
        new_post: create_post(text: $text) {
          id
        }
      }
    `,
    { text: "Hello, world!" },
  )

  const { posts } = await client.request(`
    query {
      posts {
        id
        text
      }
    }
  `)

  expect(posts).toEqual([{ id: 1, text: "Hello, world!" }])
})
