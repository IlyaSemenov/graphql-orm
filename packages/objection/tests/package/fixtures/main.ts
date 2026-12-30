import type { GraphQLResolveInfo } from "graphql"
import { buildSchema, graphql } from "graphql"
import Knex from "knex"

import { resolveUserPage, resolveUsers, selections, UserModel } from "./resolvers.ts"

const knex = Knex({ client: "sqlite3", connection: ":memory:", useNullAsDefault: true })
UserModel.knex(knex)
await knex.schema.createTable("user", table => {
  table.increments("id")
  table.text("name")
})
await UserModel.query().insert({ name: "Alice" })
await UserModel.query().insert({ name: "Bob" })

const result = await graphql({
  schema: buildSchema(`
    scalar Filter
    type Query { users(filter: Filter): [User!]!, userPage: UserPage! }
    type User { id: Int!, name(suffix: String): String! }
    type UserPage { nodes(limit: Int = 3): [User!]!, cursor: String }
  `),
  // Exercises the version-sensitive coercion of GraphQL.js: variables in arguments and directives, and the default arguments of omitted `nodes`.
  // Also reads a field with different arguments, whose values the default resolver of GraphQL.js gets from a function.
  source: `
    query ($filter: Filter, $withoutId: Boolean!) {
      users(filter: $filter) { id @skip(if: $withoutId), name, loud_name: name(suffix: "!") }
      userPage { cursor }
    }
  `,
  variableValues: { filter: { name: "Alice" }, withoutId: true },
  rootValue: {
    users: (_args: unknown, context: unknown, info: GraphQLResolveInfo) =>
      resolveUsers(context, info),
    userPage: (_args: unknown, context: unknown, info: GraphQLResolveInfo) =>
      resolveUserPage(context, info),
  },
})
console.log(JSON.stringify({ result, selections }))

await knex.destroy()
