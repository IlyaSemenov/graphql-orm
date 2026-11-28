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

  type UserPage {
    nodes(visibleOnly: Boolean = true): [User!]!
    cursor: ID
  }

  input SortOrder {
    field: String!
    reverse: Boolean
  }

  type Query {
    users(sort: SortOrder!, cursor: ID, take: Int): UserPage!
    users_by_name(cursor: ID, take: Int): UserPage!
    users_by_name_reverse(cursor: ID, take: Int): UserPage!
  }
`

const graph = r.graph({
  User: r.table(db.user, {
    modify: (query, { tree }) =>
      tree.args.visibleOnly ? query.whereNot({ name: "Hidden" }) : query,
  }),
})

const resolvers: Resolvers = {
  Query: {
    async users(_parent, args, context, info) {
      const order = args.sort
        ? { [args.sort.field]: args.sort.reverse ? "DESC" : "ASC" }
        : undefined
      return await graph.resolvePage(
        db.user.modify((q: typeof db.user) => (order ? q.order(order) : q)).order({ id: "DESC" }),
        r.cursor({ take: 2 }),
        {
          context,
          info,
        },
      )
    },
    async users_by_name(_parent, _args, context, info) {
      return await graph.resolvePage(db.user, r.cursor({ fields: ["name", "-id"], take: 2 }), {
        context,
        info,
      })
    },
    async users_by_name_reverse(_parent, _args, context, info) {
      return await graph.resolvePage(db.user, r.cursor({ fields: ["-name", "-id"], take: 2 }), {
        context,
        info,
      })
    },
  },
}

const client = await createClient({ typeDefs: schema, resolvers })

await db.user.createMany([
  { id: 1, name: "Alice" },
  { id: 2, name: "Charlie" },
  { id: 3, name: "Bob" },
  { id: 4, name: "Charlie" },
  { id: 5, name: "Hidden" },
])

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

test("users (by ID)", async () => {
  testUsers(
    "without args",
    await client.request(gql`
      {
        users(sort: { field: "id" }) {
          nodes {
            name
          }
          cursor
        }
      }
    `),
    [{ name: "Alice" }, { name: "Charlie" }],
    true,
  )
})

test("users (by name)", async () => {
  testUsers(
    "without args",
    await client.request(gql`
      {
        users(sort: { field: "name" }) {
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
    "take 1 by name",
    await client.request(gql`
      {
        users(sort: { field: "name" }, take: 1) {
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
          users(sort: { field: "name" }, cursor: $cursor, take: 2) {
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
          users(sort: { field: "name" }, cursor: $cursor) {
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
        users(sort: { field: "name" }, take: 4) {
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
        users(sort: { field: "name" }, take: 100) {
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

test("users (by name reverse)", async () => {
  testUsers(
    "without args",
    await client.request(gql`
      {
        users: users_by_name_reverse {
          nodes {
            id
            name
          }
          cursor
        }
      }
    `),
    [
      { name: "Charlie", id: 4 },
      { name: "Charlie", id: 2 },
    ],
    true,
  )

  const take1Cursor = testUsers(
    "take 1",
    await client.request(gql`
      {
        users: users_by_name_reverse(take: 1) {
          nodes {
            name
          }
          cursor
        }
      }
    `),
    [{ name: "Charlie" }],
    true,
  )

  const take2MoreAfter1Cursor = testUsers(
    "take 2 more after 1",
    await client.request(
      gql`
        query more_sections($cursor: ID) {
          users: users_by_name_reverse(cursor: $cursor, take: 2) {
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
      { name: "Charlie", id: 2 },
      { name: "Bob", id: 3 },
    ],
    true,
  )

  testUsers(
    "take the rest",
    await client.request(
      gql`
        query more_sections($cursor: ID) {
          users: users_by_name_reverse(cursor: $cursor) {
            nodes {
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
    [{ name: "Alice" }],
    false,
  )

  testUsers(
    "take 4",
    await client.request(gql`
      {
        users: users_by_name_reverse(take: 4) {
          nodes {
            id
            name
          }
          cursor
        }
      }
    `),
    [
      { name: "Charlie", id: 4 },
      { name: "Charlie", id: 2 },
      { name: "Bob", id: 3 },
      { name: "Alice", id: 1 },
    ],
    false,
  )

  testUsers(
    "take 100",
    await client.request(gql`
      {
        users: users_by_name_reverse(take: 100) {
          nodes {
            name
          }
          cursor
        }
      }
    `),
    [{ name: "Charlie" }, { name: "Charlie" }, { name: "Bob" }, { name: "Alice" }],
    false,
  )
})

test("users_by_name", async () => {
  testUsers(
    "without args",
    await client.request(gql`
      {
        users: users_by_name {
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
        users: users_by_name(take: 1) {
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
          users: users_by_name(cursor: $cursor, take: 2) {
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
          users: users_by_name(cursor: $cursor) {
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
        users: users_by_name(take: 4) {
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
        users: users_by_name(take: 100) {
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

test("users_by_name_reverse", async () => {
  testUsers(
    "without args",
    await client.request(gql`
      {
        users: users_by_name_reverse {
          nodes {
            id
            name
          }
          cursor
        }
      }
    `),
    [
      { name: "Charlie", id: 4 },
      { name: "Charlie", id: 2 },
    ],
    true,
  )

  const take1Cursor = testUsers(
    "take 1",
    await client.request(gql`
      {
        users: users_by_name_reverse(take: 1) {
          nodes {
            name
          }
          cursor
        }
      }
    `),
    [{ name: "Charlie" }],
    true,
  )

  const take2MoreAfter1Cursor = testUsers(
    "take 2 more after 1",
    await client.request(
      gql`
        query more_sections($cursor: ID) {
          users: users_by_name_reverse(cursor: $cursor, take: 2) {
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
      { name: "Charlie", id: 2 },
      { name: "Bob", id: 3 },
    ],
    true,
  )

  testUsers(
    "take the rest",
    await client.request(
      gql`
        query more_sections($cursor: ID) {
          users: users_by_name_reverse(cursor: $cursor) {
            nodes {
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
    [{ name: "Alice" }],
    false,
  )

  testUsers(
    "take 4",
    await client.request(gql`
      {
        users: users_by_name_reverse(take: 4) {
          nodes {
            id
            name
          }
          cursor
        }
      }
    `),
    [
      { name: "Charlie", id: 4 },
      { name: "Charlie", id: 2 },
      { name: "Bob", id: 3 },
      { name: "Alice", id: 1 },
    ],
    false,
  )

  testUsers(
    "take 100",
    await client.request(gql`
      {
        users: users_by_name_reverse(take: 100) {
          nodes {
            name
          }
          cursor
        }
      }
    `),
    [{ name: "Charlie" }, { name: "Charlie" }, { name: "Bob" }, { name: "Alice" }],
    false,
  )
})

test("cursor-only pages use the same visible rows as pages with nodes", async () => {
  const page = gql`
    query users($cursor: ID) {
      users: users_by_name(cursor: $cursor, take: 2) {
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
