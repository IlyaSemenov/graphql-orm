import { expect } from "bun:test"

import * as r from "@kern-orm/graphql"

import type { ResolverContext } from "../setup"
import { createClient, db, test, useBlog } from "../setup"

useBlog()

const { defineTableResolver, createGraphResolver } = r.withContext<ResolverContext>()

const User = defineTableResolver(db.user, {
  fields: { id: true, name: true },
  modify: (query, { context }) => (context.userId ? query.where({ id: context.userId }) : query),
})
const graph = createGraphResolver({ User }, { restrictFilters: true })

const client = createClient({
  typeDefs: `
    scalar Filter
    type User { id: Int!, name: String! }
    type Query { users(filter: Filter): [User!]! }
  `,
  resolvers: {
    Query: {
      users: (_parent, _args, context, info) =>
        graph.resolve(db.user.orderBy("id"), { context, info, filters: true }),
    },
  },
})

test("the bound graph passes the request context to table callbacks", async () => {
  expect(await client.request("{ users { name } }", {}, { userId: 2 })).toEqual({
    users: [{ name: "Bob" }],
  })
})

test("the bound graph applies restrictFilters", async () => {
  await expect(client.request('{ users(filter: { password: "secret" }) { id } }')).rejects.toThrow(
    "password",
  )
})
