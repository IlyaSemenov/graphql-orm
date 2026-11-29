import { Model } from "objection"
import * as r from "objection-graphql-resolver"

import type { NodeSelection } from "../../../base/tests/graphql-selections"
import { testGraphQLSelections } from "../../../base/tests/graphql-selections"
import { setupDb } from "../setup/db"

class UserModel extends Model {
  static tableName = "users"
}

const knex = await setupDb()
await knex.schema.createTable("users", table => {
  table.integer("id").primary()
  table.string("name").notNullable()
})
await knex("users").insert({ id: 1, name: "Alice" })

const graph = r.graph({
  User: r.model<NodeSelection[]>(UserModel, {
    modify(query, { context, tree }) {
      context.push({ args: tree.args, fields: Object.keys(tree.fieldsByTypeName.User!) })
      return query
    },
  }),
})

testGraphQLSelections((info, context) =>
  graph.resolvePage(UserModel.query(), r.cursor({ fields: ["id"] }), { info, context }),
)
