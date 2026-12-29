import { describe, expect } from "bun:test"

import * as r from "@kern-orm/graphql"

import type { ResolverContext } from "../setup"
import { createClient, db, recordStatements, test, useBlog } from "../setup"

useBlog()

const graph = r.graph<ResolverContext>({
  User: r.table(db.user, {
    modify: (query, { context }) =>
      context.userId ? query.where(user => user.id.ne(context.userId!)) : query,
  }),
  Post: r.table(db.post),
})
const graphOfOtherTable = r.graph({ User: r.table(db.post) })

const client = createClient({
  typeDefs: `
    type User { id: Int!, name: String! }
    type Post { id: Int!, text: String!, author: User }
    type LoginResult { token: String!, user: User }
    type Query {
      user(id: Int!): User
      users: [User!]!
      required_user(id: Int!): User
      user_of_other_table: User
    }
    type Mutation {
      create_post(id: Int!, text: String!, authorId: Int!): Post!
      login: LoginResult!
    }
  `,
  resolvers: {
    Query: {
      user: (_parent, { id }, context, info) =>
        graph.resolve(db.user.find(id).optional(), { context, info }),
      users: (_parent, _args, context, info) =>
        graph.resolve(db.user.orderBy({ name: "desc" }), { context, info }),
      required_user: (_parent, { id }, context, info) =>
        graph.resolve(db.user.find(id), { context, info }),
      user_of_other_table: (_parent, _args, context, info) =>
        graphOfOtherTable.resolve(db.user.find(1), { context, info }),
    },
    Mutation: {
      async create_post(_parent, args, context, info) {
        await db.post.insert(args)
        return await graph.resolve(db.post.find(args.id), { context, info })
      },
      login: async (_parent, _args, context, info) => ({
        token: "token",
        user: await graph.resolve(db.user.find(1), { context, info, path: ["user"] }),
      }),
    },
  },
})

test("resolves a list in the order of its query", async () => {
  expect(await client.request("{ users { name } }")).toEqual({
    users: [{ name: "Bob" }, { name: "Alice" }],
  })
})

test("resolves one object or its absence", async () => {
  expect(await client.request("{ user(id: 1) { name } }")).toEqual({ user: { name: "Alice" } })
  expect(await client.request("{ user(id: 3) { name } }")).toEqual({ user: null })
  await expect(client.request("{ required_user(id: 3) { name } }")).rejects.toThrow()
})

test("resolves the result of a mutation", async () => {
  expect(
    await client.request(
      'mutation { create_post(id: 7, text: "new", authorId: 2) { text author { name } } }',
    ),
  ).toEqual({ create_post: { text: "new", author: { name: "Bob" } } })
})

describe("path", () => {
  test("resolves an object nested in the result", async () => {
    expect(await client.request("mutation { login { token user { name } } }")).toEqual({
      login: { token: "token", user: { name: "Alice" } },
    })
  })

  test("resolves an object under several aliases with one query", async () => {
    const { result, statements } = await recordStatements(() =>
      client.request("mutation { login { user { id } member: user { name } } }"),
    )
    expect(result).toEqual({ login: { user: { id: 1 }, member: { name: "Alice" } } })
    expect(statements).toHaveLength(1)
  })

  test("runs no query for an object that the client does not select", async () => {
    const { result, statements } = await recordStatements(() =>
      client.request("mutation { login { token } }"),
    )
    expect(result).toEqual({ login: { token: "token" } })
    expect(statements).toEqual([])
  })
})

test("modify of a type changes every query of it", async () => {
  expect(await client.request("{ users { name } }", {}, { userId: 1 })).toEqual({
    users: [{ name: "Bob" }],
  })
  expect(
    await client.request(
      'mutation { create_post(id: 7, text: "new", authorId: 1) { author { name } } }',
      {},
      { userId: 1 },
    ),
  ).toEqual({ create_post: { author: null } })
})

test("rejects a query of another table", async () => {
  await expect(client.request("{ user_of_other_table { id } }")).rejects.toThrow(
    "Mismatching query table for type User: expected post, received user.",
  )
})
