import { expect, test } from "bun:test"

import gql from "graphql-tag"
import * as r from "orchid-graphql"

import type { Resolvers } from "../setup"
import { BaseTable, createClient, createDb } from "../setup"

class UserTable extends BaseTable {
  readonly table = "user"

  columns = this.setColumns(t => ({
    id: t.identity().primaryKey(),
    name: t.text(),
  }))
}

const db = await createDb({
  user: UserTable,
})

await db.$query`
  create table "user" (
    id serial primary key,
    name varchar(100) not null
  );
`

const schema = gql`
  type User {
    id: Int!
    name: String!
  }

  type Query {
    user(id: Int!): User
    users: [User!]!
  }
`

const graph = r.graph({
  User: r.table(db.user),
})

const resolvers: Resolvers = {
  Query: {
    async user(_parent, { id }, context, info) {
      return await graph.resolve(db.user.findOptional(id), { context, info })
    },
    async users(_parent, _args, context, info) {
      return await graph.resolve(db.user, { context, info })
    },
  },
}

const client = await createClient({ typeDefs: schema, resolvers })

test("access fields", async () => {
  await db.user.createMany([{ name: "Alice" }, { name: "Bob" }, { name: "Charlie" }])

  expect(
    await client.request(gql`
      {
        user(id: 1) {
          id
          name
        }
      }
    `),
    "fetch object",
  ).toEqual({
    user: { id: 1, name: "Alice" },
  })

  expect(
    await client.request(gql`
      {
        user(id: 2) {
          name
        }
      }
    `),
    "fetch object",
  ).toEqual({
    user: { name: "Bob" },
  })

  expect(
    await client.request(gql`
      {
        user(id: 9562876) {
          id
          name
        }
      }
    `),
    "fetch missing object",
  ).toEqual({ user: null })

  expect(
    await client.request(gql`
      {
        users {
          name
        }
      }
    `),
    "fetch objects",
  ).toEqual({
    users: [{ name: "Alice" }, { name: "Bob" }, { name: "Charlie" }],
  })
})
