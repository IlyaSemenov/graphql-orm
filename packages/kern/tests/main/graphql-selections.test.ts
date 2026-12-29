import * as r from "@kern-orm/graphql"

import type { NodeSelection } from "../../../base/tests/graphql-selections"
import { testGraphQLSelections } from "../../../base/tests/graphql-selections"
import { db, testTransaction, useTestFixture } from "../setup"

useTestFixture(async () => {
  await db.$script`create table "user" (id integer primary key, name text not null, password text)`
  await db.user.insert({ id: 1, name: "Alice", password: "" })
})

const graph = r.graph({
  User: r.table<NodeSelection[]>(db.user, {
    modify(query, { context, tree }) {
      context.push({ args: tree.args, fields: Object.keys(tree.fieldsByTypeName.User!) })
      return query
    },
  }),
})

testGraphQLSelections((info, context) =>
  testTransaction(() =>
    graph.resolvePage(db.user, r.cursor({ fields: ["id"] }), { info, context }),
  ),
)
