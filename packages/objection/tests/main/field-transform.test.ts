import { expect, test } from "bun:test"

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
        join: { from: "user.id", to: "post.user_id" },
      },
    }
  }

  declare id?: number
  declare name?: string
  declare password?: string
}

class PostModel extends Model {
  static tableName = "post"

  declare id?: number
  declare user_id?: number
}

const schema = gql`
  type User {
    id: Int!
    name: String!
    # empty if not allowed
    password: String
    summary: String!
    masked_name: String!
    masked_name_copy: String!
    posts: PostPage!
  }

  type Post {
    id: Int!
  }

  type PostPage {
    nodes: [Post!]!
  }

  type Query {
    user(id: Int!): User
  }
`

const maskedName = r.field({ tableField: "name", transform: () => "***" })

const graph = r.graph<{ userId: string }>({
  User: r.model(UserModel, {
    fields: {
      id: true,
      name: true,
      password: r.field({
        transform(password, user, { context }) {
          if (context.userId && context.userId === user.id) {
            return password
          } else {
            return undefined
          }
        },
      }),
      summary: r.field({
        tableField: "name",
        transform: (name, user) => `${name}, posts on the page: ${user.posts.nodes.length}`,
      }),
      masked_name: (query, context) =>
        maskedName(query, context).runAfter((user: any) => {
          user.masked_name_copy = user.masked_name
          return user
        }),
      // Set by the hook of masked_name.
      masked_name_copy: query => query,
      posts: r.page(r.cursor({ fields: ["id"], take: 2 })),
    },
  }),
  Post: r.model(PostModel),
})

const resolvers: Resolvers = {
  Query: {
    user(_parent, { id }, context, info) {
      return graph.resolve(UserModel.query().findById(id), { context, info })
    },
  },
}

const { client, knex } = await setup({ typeDefs: schema, resolvers })

await knex.schema.createTable("user", table => {
  table.increments("id").notNullable().primary()
  table.string("name").notNullable()
  table.string("password").notNullable()
})
await knex.schema.createTable("post", table => {
  table.increments("id").notNullable().primary()
  table.integer("user_id").notNullable().references("user.id")
})

test("field transform", async () => {
  await UserModel.query().insert({ name: "Alice", password: "secret" })

  expect(
    await client.request(gql`
      {
        user(id: 1) {
          id
          name
          password
        }
      }
    `),
    "reject password to public",
  ).toEqual({
    user: { id: 1, name: "Alice", password: null },
  })

  expect(
    await client.request(
      gql`
        {
          user(id: 1) {
            id
            name
            password
          }
        }
      `,
      undefined,
      { user_id: "2" },
    ),
    "reject password to other users",
  ).toEqual({
    user: { id: 1, name: "Alice", password: null },
  })

  expect(
    await client.request(
      gql`
        {
          user(id: 1) {
            id
            name
            password
          }
        }
      `,
      undefined,
      { user_id: "1" },
    ),
    "return own password to user",
  ).toEqual({
    user: { id: 1, name: "Alice", password: "secret" },
  })
})

test("field transform reads a page selected after its field", async () => {
  await UserModel.query().insert({ name: "Alice", password: "secret" })
  await PostModel.query().insertGraph([{ user_id: 1 }, { user_id: 1 }, { user_id: 1 }])

  expect(
    await client.request(gql`
      {
        user(id: 1) {
          summary
          posts {
            nodes {
              id
            }
          }
        }
      }
    `),
  ).toEqual({
    user: {
      summary: "Alice, posts on the page: 2",
      posts: { nodes: [{ id: 1 }, { id: 2 }] },
    },
  })
})

test("hook of a custom field resolver reads the transformed value", async () => {
  const { id } = await UserModel.query().insert({ name: "Alice", password: "secret" })

  expect(
    await client.request(
      gql`
        query ($id: Int!) {
          user(id: $id) {
            masked_name
            masked_name_copy
            posts {
              nodes {
                id
              }
            }
          }
        }
      `,
      { id },
    ),
  ).toEqual({
    user: { masked_name: "***", masked_name_copy: "***", posts: { nodes: [] } },
  })
})
