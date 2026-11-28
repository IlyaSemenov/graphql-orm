import { expect, test } from "bun:test"

import gql from "graphql-tag"
import { Model } from "objection"
import * as r from "objection-graphql-resolver"

import type { Resolvers } from "../setup"
import { setup } from "../setup"

class LogModel extends Model {
  static tableName = "log"
  static override idColumn = null
  declare message: string
}

const schema = gql`
  type Log {
    message: String!
  }

  type Query {
    logs: [Log!]!
  }
`

const graph = r.graph({
  Log: r.model(LogModel),
})

const resolvers: Resolvers = {
  Query: {
    logs: (_parent, _args, context, info) => graph.resolve(LogModel.query(), { context, info }),
  },
}

const { client, knex } = await setup({ typeDefs: schema, resolvers })

await knex.schema.createTable("log", log => {
  log.string("message").notNullable()
})

test("resolve a model without an ID column when no column is requested", async () => {
  await LogModel.query().insert({ message: "hello" })

  expect(
    await client.request(gql`
      {
        logs {
          __typename
        }
      }
    `),
  ).toEqual({
    logs: [{ __typename: "Log" }],
  })
})
