import { expect, test } from "bun:test"

import gql from "graphql-tag"
import { Model } from "objection"
import * as r from "objection-graphql-resolver"

import type { Resolvers } from "../setup"
import { setup } from "../setup"

class UserModel extends Model {
  static tableName = "user"

  declare id?: number
  declare name?: string
}

const schema = gql`
  type User {
    id: Int!
    name: String!
  }

  type UserPage {
    nodes(visibleOnly: Boolean = true): [User!]!
    cursor: ID
  }

  type Query {
    users(cursor: ID, take: Int): UserPage!
    reverse_users(cursor: ID, take: Int): UserPage!
  }
`

const graph = r.graph({
  User: r.model(UserModel, {
    modify: (query, { tree }) => (tree.args.visibleOnly ? query.whereNot("name", "Hidden") : query),
  }),
})

const resolvers: Resolvers = {
  Query: {
    users(_parent, _args, context, info) {
      return graph.resolvePage(UserModel.query(), r.cursor({ fields: ["name", "-id"], take: 2 }), {
        context,
        info,
      })
    },
    reverse_users(_parent, _args, context, info) {
      return graph.resolvePage(UserModel.query(), r.cursor({ fields: ["-name", "-id"], take: 2 }), {
        context,
        info,
      })
    },
  },
}

const { client, knex } = await setup({ typeDefs: schema, resolvers })

await knex.schema.createTable("user", table => {
  table.increments("id").notNullable().primary()
  table.string("name").notNullable()
})

await UserModel.query().insertGraph([
  { name: "Alice" },
  { name: "Charlie" },
  { name: "Bob" },
  { name: "Charlie" },
  { name: "Hidden" },
])

test("root pagination", async () => {
  function testUsers(name: string, response: any, users: any[], mustHaveCursor: boolean) {
    const { cursor, nodes } = response.users
    if (mustHaveCursor) {
      expect(cursor, `${name}: has cursor`).toBeTruthy()
    } else {
      expect(cursor, `${name}: has no cursor`).toBeFalsy()
    }
    expect(nodes, name).toEqual(users)
    return cursor
  }

  testUsers(
    "without args",
    await client.request(gql`
      {
        users {
          nodes {
            name
          }
          cursor
        }
      }
    `),
    [{ name: "Alice" }, { name: "Bob" }],
    true,
  )

  const take1Cursor = testUsers(
    "take 1",
    await client.request(gql`
      {
        users(take: 1) {
          nodes {
            name
          }
          cursor
        }
      }
    `),
    [{ name: "Alice" }],
    true,
  )

  const take2MoreAfter1Cursor = testUsers(
    "take 2 more after 1",
    await client.request(
      gql`
        query more_sections($cursor: ID) {
          users(cursor: $cursor, take: 2) {
            nodes {
              id
              name
            }
            cursor
          }
        }
      `,
      {
        cursor: take1Cursor,
      },
    ),
    [
      { name: "Bob", id: 3 },
      { name: "Charlie", id: 4 },
    ],
    true,
  )

  testUsers(
    "take the rest",
    await client.request(
      gql`
        query more_sections($cursor: ID) {
          users(cursor: $cursor) {
            nodes {
              id
              name
            }
            cursor
          }
        }
      `,
      {
        cursor: take2MoreAfter1Cursor,
      },
    ),
    [{ name: "Charlie", id: 2 }],
    false,
  )

  testUsers(
    "take 4",
    await client.request(gql`
      {
        users(take: 4) {
          nodes {
            id
            name
          }
          cursor
        }
      }
    `),
    [
      { name: "Alice", id: 1 },
      { name: "Bob", id: 3 },
      { name: "Charlie", id: 4 },
      { name: "Charlie", id: 2 },
    ],
    false,
  )

  testUsers(
    "take 100",
    await client.request(gql`
      {
        users(take: 100) {
          nodes {
            name
          }
          cursor
        }
      }
    `),
    [{ name: "Alice" }, { name: "Bob" }, { name: "Charlie" }, { name: "Charlie" }],
    false,
  )
})

test("cursor-only pages use the same visible rows as pages with nodes", async () => {
  const page = gql`
    query users($cursor: ID) {
      users(cursor: $cursor, take: 2) {
        cursor
      }
    }
  `
  const first = await client.request<{ users: { cursor: string } }>(page)
  expect(first.users.cursor).toEqual(expect.any(String))
  expect(await client.request(page, { cursor: first.users.cursor })).toEqual({
    users: { cursor: null },
  })
})
