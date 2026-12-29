import { expect, test } from "bun:test"

import gql from "graphql-tag"
import { Model } from "objection"
import * as r from "objection-graphql-resolver"

import type { Resolvers } from "../setup"
import { createClient, setup } from "../setup"

class UserModel extends Model {
  static tableName = "user"

  declare id?: number
  declare name?: string
  declare password?: string
}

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
  User: r.model(UserModel),
})

const defaultGraph1 = r.graph(
  {
    User: r.model(UserModel),
  },
  { allowAllFields: false },
)

const secureGraph = r.graph({
  User: r.model(UserModel, {
    fields: {
      id: true,
      name: true,
    },
  }),
})

const graph1 = r.graph({
  User: r.model(UserModel, {
    allowAllFields: true,
    fields: {
      id: true,
      name: true,
    },
  }),
})

const graph2 = r.graph(
  {
    User: r.model(UserModel, {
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
    default_user(_parent, { id }, context, info) {
      return defaultGraph.resolve(UserModel.query().findById(id), {
        context,
        info,
      })
    },
    default_user1(_parent, { id }, context, info) {
      return defaultGraph1.resolve(UserModel.query().findById(id), {
        context,
        info,
      })
    },
    secure_user(_parent, { id }, context, info) {
      return secureGraph.resolve(UserModel.query().findById(id), {
        context,
        info,
      })
    },
    user1(_parent, { id }, context, info) {
      return graph1.resolve(UserModel.query().findById(id), { context, info })
    },
    user2(_parent, { id }, context, info) {
      return graph2.resolve(UserModel.query().findById(id), { context, info })
    },
  },
}

const { client, knex } = await setup({ typeDefs: schema, resolvers })

await knex.schema.createTable("user", table => {
  table.increments("id").notNullable().primary()
  table.string("name").notNullable()
  table.string("password").notNullable()
})

test("model resolver fields access", async () => {
  await UserModel.query().insertGraph([{ name: "Alice", password: "secret" }])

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
    "model-level allowAllFields",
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

// A plain object inherits `toString` from `Object.prototype`.
test("column named toString of a model with modifiers", async () => {
  class MemberModel extends Model {
    static tableName = "member"
  }
  const graph = r.graph({
    Member: r.model(MemberModel, { modifiers: { first: query => query.where({ id: 1 }) } }),
  })
  const client = await createClient({
    typeDefs: gql`
      type Member {
        toString: String!
      }
      type Query {
        members: [Member!]!
      }
    `,
    resolvers: {
      Query: {
        members: (_parent, _args, context, info) =>
          graph.resolve(MemberModel.query(), { context, info }),
      },
    },
  })
  await knex.schema.createTable("member", table => {
    table.increments("id").notNullable().primary()
    table.string("toString").notNullable()
  })
  await knex("member").insert({ toString: "Alice" })
  expect(
    await client.request(gql`
      {
        members {
          toString
        }
      }
    `),
  ).toEqual({ members: [{ toString: "Alice" }] })
})
