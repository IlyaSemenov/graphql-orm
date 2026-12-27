import { expect, mock, test } from "bun:test"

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
  }

  type Mutation {
    login(id: Int!): LoginResult!
  }

  type LoginResult {
    token: String!
    user: User!
  }
`

const graph = r.graph({
  User: r.table(db.user),
})

const onUserQuery = mock(() => {})

const resolvers: Resolvers = {
  Query: {},
  Mutation: {
    async login(_parent, args, context, info) {
      const user = await graph.resolve(db.user.find(args.id).beforeQuery(onUserQuery), {
        context,
        info,
        path: ["user"],
      })
      const token = "xyzzy"
      return { user, token }
    },
  },
}

const client = await createClient({ typeDefs: schema, resolvers })

test("root query sub-field", async () => {
  await db.user.create({ name: "Alice" })

  expect(
    await client.request(gql`
      mutation {
        login(id: 1) {
          token
          user {
            name
          }
        }
      }
    `),
  ).toEqual({ login: { token: "xyzzy", user: { name: "Alice" } } })

  expect(onUserQuery).toHaveBeenCalledTimes(1)
  onUserQuery.mockClear()
  expect(
    await client.request(gql`
      mutation {
        login(id: 1) {
          token
        }
      }
    `),
  ).toEqual({ login: { token: "xyzzy" } })
  expect(
    await client.request(gql`
      mutation {
        login(id: 1) {
          user: token
        }
      }
    `),
  ).toEqual({ login: { user: "xyzzy" } })
  expect(onUserQuery).not.toHaveBeenCalled()
})

test("root query sub-field under aliases", async () => {
  const { id } = await db.user.create({ name: "Alice" })

  onUserQuery.mockClear()
  expect(
    await client.request(
      gql`
        mutation ($id: Int!) {
          login(id: $id) {
            member: user {
              name
            }
          }
        }
      `,
      { id },
    ),
  ).toEqual({ login: { member: { name: "Alice" } } })
  expect(onUserQuery).toHaveBeenCalledTimes(1)

  onUserQuery.mockClear()
  expect(
    await client.request(
      gql`
        mutation ($id: Int!) {
          login(id: $id) {
            user {
              id
            }
            member: user {
              name
            }
          }
        }
      `,
      { id },
    ),
  ).toEqual({ login: { user: { id }, member: { name: "Alice" } } })
  expect(onUserQuery).toHaveBeenCalledTimes(1)
})
