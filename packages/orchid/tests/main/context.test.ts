import { beforeEach, expect, test } from "bun:test"

import gql from "graphql-tag"
import * as r from "orchid-graphql"

import type { ResolverContext } from "../setup"
import { BaseTable, createClient, createDb } from "../setup"

class UserTable extends BaseTable {
  readonly table = "user"

  columns = this.setColumns(t => ({
    id: t.identity().primaryKey(),
    name: t.text(),
    password: t.text(),
  }))
}

const db = await createDb({ user: UserTable })

await db.$query`
  create table "user" (
    id serial primary key,
    name text not null,
    password text not null
  );
`

const { defineTableResolver, createGraphResolver } = r.withContext<ResolverContext>()

const User = defineTableResolver(db.user, {
  fields: { id: true, name: true },
  modify: (query, { context }) => (context.userId ? query.where({ id: context.userId }) : query),
})
const graph = createGraphResolver({ User }, { restrictFilters: true })

const client = await createClient({
  typeDefs: gql`
    scalar Filter

    type User {
      id: Int!
      name: String!
    }

    type Query {
      users(filter: Filter): [User!]!
    }
  `,
  resolvers: {
    Query: {
      users: async (_parent, _args, context, info) =>
        await graph.resolve(db.user, { context, info, filters: true }),
    },
  },
})

beforeEach(async () => {
  await db.user.createMany([
    { id: 1, name: "Alice", password: "a" },
    { id: 2, name: "Bob", password: "b" },
  ])
})

test("the bound graph passes the request context to table callbacks", async () => {
  expect(await client.request("{ users { name } }", undefined, { user_id: "2" })).toEqual({
    users: [{ name: "Bob" }],
  })
})

test("the bound graph applies restrictFilters", async () => {
  await expect(client.request('{ users(filter: { password: "a" }) { id } }')).rejects.toThrow(
    "password",
  )
})
