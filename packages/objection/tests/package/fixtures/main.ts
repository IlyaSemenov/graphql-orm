import type { GraphQLResolveInfo } from "graphql"
import { buildSchema, graphql } from "graphql"
import Knex from "knex"

import { resolveUsers, UserModel } from "./resolvers.ts"

const knex = Knex({ client: "sqlite3", connection: ":memory:", useNullAsDefault: true })
UserModel.knex(knex)
await knex.schema.createTable("user", table => {
  table.increments("id")
  table.text("name")
})
await UserModel.query().insert({ name: "Alice" })

const result = await graphql({
  schema: buildSchema(`
    type Query { users: [User!]! }
    type User { id: Int!, name: String! }
  `),
  source: "{ users { id name } }",
  rootValue: {
    users: (_args: unknown, context: unknown, info: GraphQLResolveInfo) =>
      resolveUsers(context, info),
  },
})
console.log(JSON.stringify(result))

await knex.destroy()
