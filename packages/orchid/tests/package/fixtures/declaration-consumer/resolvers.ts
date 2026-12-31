// Uses the resolvers of the consumer through their emitted declarations.
// Keep a call marked with `@ts-expect-error` on one line, so that the directive covers its error in every version of TypeScript.

import type { GraphQLResolveInfo } from "graphql"
import * as r from "orchid-graphql"
import type { Query, Table } from "orchid-orm"

import {
  contextFunctions,
  createGraphResolver,
  defineTableResolver,
  graph,
  page,
  paginator,
  relation,
  upperCase,
  user,
} from "../declarations/resolvers.js"

declare const info: GraphQLResolveInfo
declare const query: Query
declare const table: Table

r.graph({ User: user })
r.graph({ User: r.table(table, { fields: { name: upperCase, posts: page, friends: relation } }) })
void graph.resolvePage(query, paginator, { context: undefined, info })
contextFunctions.createGraphResolver({ User: contextFunctions.defineTableResolver(table) })
createGraphResolver({
  User: defineTableResolver(table, {
    modify: (query, { context }) => query.where({ id: context.userId }),
  }),
})

// @ts-expect-error A field resolver does not resolve a type.
r.graph({ User: upperCase })

// @ts-expect-error The options need the resolve info of GraphQL.
void graph.resolvePage(query, paginator, { context: undefined })
