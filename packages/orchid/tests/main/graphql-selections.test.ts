import * as r from "orchid-graphql"

import type { NodeSelection } from "../../../base/tests/graphql-selections"
import { testGraphQLSelections } from "../../../base/tests/graphql-selections"
import { BaseTable, createDb } from "../setup/db"

class UserTable extends BaseTable {
  readonly table = "users"
  columns = this.setColumns(t => ({ id: t.integer().primaryKey(), name: t.text() }))
}

const db = await createDb({ users: UserTable })
await db.$query`CREATE TABLE users (id integer PRIMARY KEY, name text NOT NULL)`
await db.users.create({ id: 1, name: "Alice" })

const graph = r.graph({
  User: r.table<NodeSelection[]>(db.users, {
    modify(query, { context, tree }) {
      context.push({ args: tree.args, fields: Object.keys(tree.fieldsByTypeName.User!) })
      return query
    },
  }),
})

testGraphQLSelections((info, context) =>
  graph.resolvePage(db.users, r.cursor({ fields: ["id"] }), { info, context }),
)
