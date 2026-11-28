import { expect, test } from "bun:test"
import assert from "node:assert"

import gql from "graphql-tag"
import { Model, ref } from "objection"
import * as r from "objection-graphql-resolver"

import type { Resolvers } from "../setup"
import { setup } from "../setup"

class UserModel extends Model {
  static tableName = "user"

  declare id?: number
  declare name?: string

  get url() {
    assert(this.id !== undefined)
    return `/user/${this.id}`
  }

  get upper_name() {
    assert(this.name !== undefined)
    return this.name.toUpperCase()
  }
}

const schema = gql`
  type User {
    id: Int!
    name: String!
    url: String!
    upper_name: String!
  }

  type Query {
    user(id: Int!): User
  }
`

const graph = r.graph({
  User: r.model(UserModel, {
    fields: {
      id: true,
      name: true,
      // Guarded
      url: query => query.select(ref("user.id")),
      // Naive
      upper_name: true,
    },
  }),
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
})

test("virtual fields", async () => {
  await UserModel.query().insert({ name: "Alice" })

  expect(
    await client.request(gql`
      {
        user(id: 1) {
          url
        }
      }
    `),
    "fetch guarded virtual field",
  ).toEqual({
    user: { url: "/user/1" },
  })

  await expect(
    client.request(gql`
      {
        user(id: 1) {
          upper_name
        }
      }
    `),
    "break on fetching naive virtual field",
  ).rejects.toThrow()

  expect(
    await client.request(gql`
      {
        user(id: 1) {
          name
          upper_name
        }
      }
    `),
    "fetch naive virtual field with manual ref",
  ).toEqual({
    user: { name: "Alice", upper_name: "ALICE" },
  })
})
