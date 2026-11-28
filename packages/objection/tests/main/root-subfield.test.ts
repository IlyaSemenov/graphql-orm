import { expect, mock, test } from "bun:test"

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
  }

  type Mutation {
    login(id: Int!): LoginResult!
  }

  type LoginResult {
    token: String!
    user: User!
  }
`

const graph = r.graph({
  User: r.model(UserModel),
})

const onUserQuery = mock(() => {})

const resolvers: Resolvers = {
  Query: {},
  Mutation: {
    async login(_parent, args, context, info) {
      const user = await graph.resolve(UserModel.query().findById(args.id).runBefore(onUserQuery), {
        context,
        info,
        path: ["user"],
      })
      const token = "xyzzy"
      return { user, token }
    },
  },
}

const { client, knex } = await setup({ typeDefs: schema, resolvers })

await knex.schema.createTable("user", table => {
  table.increments("id").notNullable().primary()
  table.string("name").notNullable()
})

test("root query sub-field", async () => {
  await UserModel.query().insert({ name: "Alice" })

  expect(
    await client.request(gql`
      mutation {
        login(id: 1) {
          token
          user {
            name
          }
        }
      }
    `),
  ).toEqual({ login: { token: "xyzzy", user: { name: "Alice" } } })

  expect(onUserQuery).toHaveBeenCalledTimes(1)
  onUserQuery.mockClear()
  expect(
    await client.request(gql`
      mutation {
        login(id: 1) {
          token
        }
      }
    `),
  ).toEqual({ login: { token: "xyzzy" } })
  expect(
    await client.request(gql`
      mutation {
        login(id: 1) {
          user: token
        }
      }
    `),
  ).toEqual({ login: { user: "xyzzy" } })
  expect(onUserQuery).not.toHaveBeenCalled()
})
