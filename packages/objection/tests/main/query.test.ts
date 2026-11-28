import { expect, test } from "bun:test"

import gql from "graphql-tag"
import { Model } from "objection"
import * as r from "objection-graphql-resolver"

import type { Resolvers } from "../setup"
import { setup } from "../setup"

class UserModel extends Model {
  static tableName = "user"

  declare id?: number
  declare name?: string
}

const schema = gql`
  type User {
    id: Int!
    name: String!
  }

  type Query {
    user(id: Int!): User
    users: [User!]!
  }
`

const graph = r.graph({
  User: r.model(UserModel),
})

const resolvers: Resolvers = {
  Query: {
    user(_parent, { id }, context, info) {
      return graph.resolve(UserModel.query().findById(id), { context, info })
    },
    users(_parent, _args, context, info) {
      return graph.resolve(UserModel.query(), { context, info })
    },
  },
}

const { client, knex } = await setup({ typeDefs: schema, resolvers })

await knex.schema.createTable("user", table => {
  table.increments("id").notNullable().primary()
  table.string("name").notNullable()
})

test("access fields", async () => {
  await UserModel.query().insertGraph([{ name: "Alice" }, { name: "Bob" }, { name: "Charlie" }])

  expect(
    await client.request(gql`
      {
        user(id: 1) {
          id
          name
        }
      }
    `),
    "fetch object",
  ).toEqual({
    user: { id: 1, name: "Alice" },
  })

  expect(
    await client.request(gql`
      {
        user(id: 2) {
          name
        }
      }
    `),
    "fetch object",
  ).toEqual({
    user: { name: "Bob" },
  })

  expect(
    await client.request(gql`
      {
        user(id: 9562876) {
          id
          name
        }
      }
    `),
    "fetch missing object",
  ).toEqual({ user: null })

  expect(
    await client.request(gql`
      {
        users {
          name
        }
      }
    `),
    "fetch objects",
  ).toEqual({
    users: [{ name: "Alice" }, { name: "Bob" }, { name: "Charlie" }],
  })
})
