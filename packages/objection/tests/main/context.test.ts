import { expect, test } from "bun:test"

import gql from "graphql-tag"
import { Model } from "objection"
import * as r from "objection-graphql-resolver"

import type { ResolverContext } from "../setup"
import { setup } from "../setup"

class UserModel extends Model {
  static tableName = "user"

  declare id: number
  declare name: string
  declare password: string
}

const { defineModelResolver, createGraphResolver } = r.withContext<ResolverContext>()

const User = defineModelResolver(UserModel, {
  fields: { id: true, name: true },
  modify: (query, { context }) => (context.userId ? query.where("id", context.userId) : query),
})
const graph = createGraphResolver({ User }, { restrictFilters: true })

const { client, knex } = await setup({
  typeDefs: gql`
    scalar Filter

    type User {
      id: Int!
      name: String!
    }

    type Query {
      users(filter: Filter): [User!]!
    }
  `,
  resolvers: {
    Query: {
      users: (_parent, _args, context, info) =>
        graph.resolve(UserModel.query(), { context, info, filters: true }),
    },
  },
})

await knex.schema.createTable("user", table => {
  table.increments("id").notNullable().primary()
  table.string("name").notNullable()
  table.string("password").notNullable()
})
await UserModel.query().insertGraph([
  { name: "Alice", password: "a" },
  { name: "Bob", password: "b" },
])

test("the bound graph passes the request context to model callbacks", async () => {
  expect(await client.request("{ users { name } }", undefined, { user_id: "2" })).toEqual({
    users: [{ name: "Bob" }],
  })
})

test("the bound graph applies restrictFilters", async () => {
  await expect(client.request('{ users(filter: { password: "a" }) { id } }')).rejects.toThrow(
    "password",
  )
})
