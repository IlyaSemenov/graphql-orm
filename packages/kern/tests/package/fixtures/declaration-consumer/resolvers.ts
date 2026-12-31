// Uses the resolvers of the consumer through their emitted declarations.
// Keep a call marked with `@ts-expect-error` on one line, so that the directive covers its error in every version of TypeScript.

import * as r from "@kern-orm/graphql"
import type { GraphQLResolveInfo } from "graphql"

import {
  contextFunctions,
  createGraphResolver,
  db,
  defineTableResolver,
  graph,
  page,
  paginator,
  relation,
  upperCase,
  user,
} from "../declarations/resolvers.js"

declare const info: GraphQLResolveInfo

r.graph({ User: user })
r.graph({ User: r.table(db.user, { fields: { name: upperCase, posts: page, friends: relation } }) })
void graph.resolvePage(db.user, paginator, { context: undefined, info })
contextFunctions.createGraphResolver({ User: contextFunctions.defineTableResolver(db.user) })
createGraphResolver({
  User: defineTableResolver(db.user, {
    modify: (query, { context }) => query.where({ id: context.userId }),
  }),
})

// @ts-expect-error A field resolver does not resolve a type.
r.graph({ User: upperCase })

// @ts-expect-error The options need the resolve info of GraphQL.
void graph.resolvePage(db.user, paginator, { context: undefined })
