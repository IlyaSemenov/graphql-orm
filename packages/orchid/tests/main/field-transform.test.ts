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
    password: t.text(),
  }))
}

const db = await createDb({
  user: UserTable,
})

await db.$query`
  create table "user" (
    id serial primary key,
    name varchar(100) not null,
    password varchar(32) not null
  );
`

const schema = gql`
  type User {
    id: Int!
    name: String!
    # empty if not allowed
    password: String
  }

  type Query {
    user(id: Int!): User
  }
`

const graph = r.graph<{ userId: string }>({
  User: r.table(db.user, {
    fields: {
      id: true,
      name: true,
      password: r.field({
        transform(password, user, { context }) {
          if (context.userId && context.userId === user.id) {
            return password
          } else {
            return undefined
          }
        },
      }),
    },
  }),
})

const resolvers: Resolvers = {
  Query: {
    async user(_parent, { id }, context, info) {
      return await graph.resolve(db.user.findOptional(id), { context, info })
    },
  },
}

const client = await createClient({ typeDefs: schema, resolvers })

test("field transform", async () => {
  await db.user.create({ name: "Alice", password: "secret" })

  expect(
    await client.request(gql`
      {
        user(id: 1) {
          id
          name
          password
        }
      }
    `),
    "reject password to public",
  ).toEqual({
    user: { id: 1, name: "Alice", password: null },
  })

  expect(
    await client.request(
      gql`
        {
          user(id: 1) {
            id
            name
            password
          }
        }
      `,
      undefined,
      { user_id: "2" },
    ),
    "reject password to other users",
  ).toEqual({
    user: { id: 1, name: "Alice", password: null },
  })

  expect(
    await client.request(
      gql`
        {
          user(id: 1) {
            id
            name
            password
          }
        }
      `,
      undefined,
      { user_id: "1" },
    ),
    "return own password to user",
  ).toEqual({
    user: { id: 1, name: "Alice", password: "secret" },
  })
})
