import { expect, test } from "bun:test"
import { setTimeout } from "node:timers/promises"

import gql from "graphql-tag"
import { Model } from "objection"
import * as r from "objection-graphql-resolver"

import type { Resolvers } from "../setup"
import { setup } from "../setup"

class UserModel extends Model {
  static tableName = "user"

  static get relationMappings() {
    return {
      posts: {
        relation: Model.HasManyRelation,
        modelClass: PostModel,
        join: { from: "user.id", to: "post.author_id" },
      },
    }
  }

  declare id?: number
  declare name?: string
}

class PostModel extends Model {
  static tableName = "post"

  static get relationMappings() {
    return {
      author: {
        relation: Model.BelongsToOneRelation,
        modelClass: UserModel,
        join: { from: "post.author_id", to: "user.id" },
      },
    }
  }

  declare id?: number
  declare text?: string
  declare author_id?: number | null
}

const schema = gql`
  type User {
    id: Int!
    name: String!
    posts: [Post!]!
    failing_posts: [Post!]!
    posts_page(cursor: String): PostPage!
  }

  type Post {
    id: Int!
    text: String!
    # null if not allowed
    author: User
    author_or_guest: User!
  }

  type PostPage {
    nodes: [Post!]!
    cursor: String
  }

  type Query {
    user(id: Int!): User
    users: [User!]!
    posts: [Post!]!
  }
`

const graph = r.graph<{ userId: string }>({
  User: r.model(UserModel, {
    fields: {
      id: true,
      name: true,
      posts: r.relation({
        modify: query => query.orderBy("text"),
        async transform(posts, user) {
          await setTimeout(1)
          return posts.filter((post: any) => !post.text.endsWith(`hidden from ${user.name}>`))
        },
      }),
      failing_posts: r.relation({
        tableField: "posts",
        transform() {
          throw new Error("Transform failed.")
        },
      }),
      posts_page: r.page(r.cursor({ fields: ["text"], take: 2 }), {
        tableField: "posts",
        transform: (page, user) => ({
          ...page,
          nodes: page.nodes.filter((post: any) => !post.text.endsWith(`hidden from ${user.name}>`)),
        }),
      }),
    },
  }),
  Post: r.model(PostModel, {
    fields: {
      id: true,
      text: r.field({ transform: text => `<${text}>` }),
      author: r.relation({
        transform: (author, _post, { context }) => (context.userId ? author : null),
      }),
      author_or_guest: r.relation({
        tableField: "author",
        transform: author => (author === null ? { name: "Guest", posts: [] } : author),
      }),
    },
  }),
})

const resolvers: Resolvers = {
  Query: {
    user(_parent, { id }, context, info) {
      return graph.resolve(UserModel.query().findById(id), { context, info })
    },
    users(_parent, _args, context, info) {
      return graph.resolve(UserModel.query().orderBy("id"), { context, info })
    },
    posts(_parent, _args, context, info) {
      return graph.resolve(PostModel.query().orderBy("id"), { context, info })
    },
  },
}

const { client, knex } = await setup({ typeDefs: schema, resolvers })

await knex.schema.createTable("user", table => {
  table.increments("id").notNullable().primary()
  table.string("name").notNullable()
})
await knex.schema.createTable("post", table => {
  table.increments("id").notNullable().primary()
  table.string("text").notNullable()
  table.integer("author_id").references("user.id")
})

await UserModel.query().insertGraph([{ name: "Alice" }, { name: "Bob" }, { name: "Charlie" }])
await PostModel.query().insertGraph([
  { author_id: 1, text: "a1" },
  { author_id: 1, text: "a2 hidden from Alice" },
  { author_id: 1, text: "a3" },
  { author_id: 1, text: "a4" },
  { author_id: 2, text: "b1 hidden from Alice" },
  { author_id: null, text: "c1" },
])

test("transform of a to-many relation", async () => {
  expect(
    await client.request(gql`
      {
        users {
          name
          posts {
            text
          }
        }
      }
    `),
  ).toEqual({
    users: [
      { name: "Alice", posts: [{ text: "<a1>" }, { text: "<a3>" }, { text: "<a4>" }] },
      { name: "Bob", posts: [{ text: "<b1 hidden from Alice>" }] },
      { name: "Charlie", posts: [] },
    ],
  })
})

test("transform of a to-one relation by the GraphQL context", async () => {
  const query = gql`
    {
      posts {
        author {
          name
        }
      }
    }
  `
  expect(await client.request(query, undefined, { user_id: "1" })).toEqual({
    posts: [
      ...["Alice", "Alice", "Alice", "Alice", "Bob"].map(name => ({ author: { name } })),
      { author: null },
    ],
  })
  expect(await client.request(query)).toEqual({
    posts: Array.from({ length: 6 }, () => ({ author: null })),
  })
})

test("transform of an absent related object", async () => {
  expect(
    await client.request(gql`
      {
        posts {
          author_or_guest {
            name
          }
        }
      }
    `),
  ).toEqual({
    posts: ["Alice", "Alice", "Alice", "Alice", "Bob", "Guest"].map(name => ({
      author_or_guest: { name },
    })),
  })
})

test("transform of a nested relation", async () => {
  const { posts } = await client.request<any>(gql`
    {
      posts {
        author_or_guest {
          name
          posts {
            text
          }
        }
      }
    }
  `)
  expect(posts[0]).toEqual({
    author_or_guest: {
      name: "Alice",
      posts: [{ text: "<a1>" }, { text: "<a3>" }, { text: "<a4>" }],
    },
  })
  expect(posts[5]).toEqual({ author_or_guest: { name: "Guest", posts: [] } })
})

test("transform of a paginated relation", async () => {
  const query = gql`
    query ($cursor: String) {
      user(id: 1) {
        name
        posts_page(cursor: $cursor) {
          nodes {
            text
          }
          cursor
        }
      }
    }
  `
  const page1 = await client.request<any>(query)
  expect(page1).toEqual({
    user: {
      name: "Alice",
      posts_page: { nodes: [{ text: "<a1>" }], cursor: expect.any(String) },
    },
  })
  // The cursor points past the last post of the original page, even though the transform removed it.
  const page2 = await client.request<any>(query, { cursor: page1.user.posts_page.cursor })
  expect(page2.user.posts_page).toEqual({
    nodes: [{ text: "<a3>" }, { text: "<a4>" }],
    cursor: null,
  })
})

test("error in a relation transform", async () => {
  await expect(
    client.request(gql`
      {
        users {
          failing_posts {
            id
          }
        }
      }
    `),
  ).rejects.toThrow("Transform failed.")
})
