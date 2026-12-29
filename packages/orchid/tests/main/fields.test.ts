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

class MemberTable extends BaseTable {
  readonly table = "member"

  columns = this.setColumns(t => ({
    id: t.identity().primaryKey(),
    constructor: t.text(),
  }))
}

const db = await createDb({
  member: MemberTable,
  user: UserTable,
})

await db.$query`
  create table "user" (
    id serial primary key,
    name varchar(100) not null,
    password varchar(32) not null
  );
  create table member (
    id serial primary key,
    constructor text not null
  );
`

const schema = gql`
  type User {
    id: Int!
    name: String!
    password: String!
    constructor: String
  }

  type Query {
    default_user(id: Int!): User
    default_user1(id: Int!): User
    secure_user(id: Int!): User
    user1(id: Int!): User
    user2(id: Int!): User
  }
`

const defaultGraph = r.graph({
  User: r.table(db.user),
})

const defaultGraph1 = r.graph(
  {
    User: r.table(db.user),
  },
  { allowAllFields: false },
)

const secureGraph = r.graph({
  User: r.table(db.user, {
    fields: {
      id: true,
      name: true,
    },
  }),
})

const graph1 = r.graph({
  User: r.table(db.user, {
    allowAllFields: true,
    fields: {
      id: true,
      name: true,
    },
  }),
})

const graph2 = r.graph(
  {
    User: r.table(db.user, {
      fields: {
        id: true,
        name: true,
      },
    }),
  },
  { allowAllFields: true },
)

const resolvers: Resolvers = {
  Query: {
    async default_user(_parent, { id }, context, info) {
      return await defaultGraph.resolve(db.user.findOptional(id), {
        context,
        info,
      })
    },
    async default_user1(_parent, { id }, context, info) {
      return await defaultGraph1.resolve(db.user.findOptional(id), {
        context,
        info,
      })
    },
    async secure_user(_parent, { id }, context, info) {
      return await secureGraph.resolve(db.user.findOptional(id), {
        context,
        info,
      })
    },
    async user1(_parent, { id }, context, info) {
      return await graph1.resolve(db.user.findOptional(id), { context, info })
    },
    async user2(_parent, { id }, context, info) {
      return await graph2.resolve(db.user.findOptional(id), { context, info })
    },
  },
}

const client = await createClient({ typeDefs: schema, resolvers })

test("table resolver fields access", async () => {
  await db.user.create({ name: "Alice", password: "secret" })

  expect(
    await client.request(gql`
      {
        user: default_user(id: 1) {
          id
          name
          password
        }
      }
    `),
    "default user",
  ).toEqual({
    user: { id: 1, name: "Alice", password: "secret" },
  })

  await expect(
    client.request(gql`
      {
        user: default_user1(id: 1) {
          id
          name
          password
        }
      }
    `),
  ).rejects.toThrow(
    "Resolver for type User must either allow all fields or specify options.fields.",
  )

  expect(
    await client.request(gql`
      {
        user: secure_user(id: 1) {
          id
          name
        }
      }
    `),
    "secure user without password",
  ).toEqual({
    user: { id: 1, name: "Alice" },
  })

  await expect(
    client.request(gql`
      {
        user: secure_user(id: 1) {
          id
          name
          password
        }
      }
    `),
  ).rejects.toThrow("No field resolver defined for field User.password")

  await expect(
    client.request(gql`
      {
        user: secure_user(id: 1) {
          constructor
        }
      }
    `),
  ).rejects.toThrow("No field resolver defined for field User.constructor")

  expect(
    await client.request(gql`
      {
        user: user1(id: 1) {
          id
          name
          password
        }
      }
    `),
    "table-level allowAllFields",
  ).toEqual({
    user: { id: 1, name: "Alice", password: "secret" },
  })

  expect(
    await client.request(gql`
      {
        user: user2(id: 1) {
          id
          name
          password
        }
      }
    `),
    "graph-level allowAllFields",
  ).toEqual({
    user: { id: 1, name: "Alice", password: "secret" },
  })
})

// A plain object inherits `constructor` from `Object.prototype`.
test("column named constructor of a table with modifiers", async () => {
  await db.member.create({ constructor: "Alice" })
  const graph = r.graph({
    Member: r.table(db.member, { modifiers: { first: query => query.where({ id: 1 }) } }),
  })
  const client = await createClient({
    typeDefs: gql`
      type Member {
        id: Int!
        constructor: String!
      }
      type Query {
        members: [Member!]!
      }
    `,
    resolvers: {
      Query: {
        members: async (_parent, _args, context, info) =>
          await graph.resolve(db.member, { context, info }),
      },
    },
  })
  expect(
    await client.request(gql`
      {
        members {
          id
          constructor
        }
      }
    `),
  ).toEqual({ members: [{ id: 1, constructor: "Alice" }] })
})
