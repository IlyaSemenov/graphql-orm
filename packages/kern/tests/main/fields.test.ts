import { describe, expect } from "bun:test"

import * as r from "@kern-orm/graphql"
import { bindSchema, declareTable, defineSchema, sql } from "kern-orm"
import * as t from "kern-orm/types"

import { createClient, database, db, recordStatements, test, useBlog } from "../setup"

useBlog()

const typeDefs = `
  type User {
    id: Int!
    name: String!
    password: String!
    title: String!
    upper_name: String!
    posts_count: Int!
    missing: String
    constructor: String
  }

  type Query {
    ${["all", "listed", "listed_and_all", "all_by_graph", "unlisted"]
      .map(name => `${name}(id: Int = 1): User`)
      .join("\n")}
  }
`

const fields = { id: true, name: true } as const

const graphs: Record<string, ReturnType<typeof r.graph>> = {
  all: r.graph({
    User: r.table(db.user, {
      allowAllFields: true,
      fields: {
        title: "name",
        upper_name: query =>
          query.select(user => ({ upper_name: sql(t.text)`upper(${user.name})` })),
        posts_count: query => query.select(user => ({ posts_count: user.posts.count() })),
      },
    }),
  }),
  listed: r.graph({ User: r.table(db.user, { fields }) }),
  listed_and_all: r.graph({ User: r.table(db.user, { fields, allowAllFields: true }) }),
  all_by_graph: r.graph({ User: r.table(db.user, { fields }) }, { allowAllFields: true }),
  unlisted: r.graph({ User: r.table(db.user) }, { allowAllFields: false }),
}

const client = createClient({
  typeDefs,
  resolvers: {
    Query: Object.fromEntries(
      Object.entries(graphs).map(([name, graph]) => [
        name,
        (_parent, { id }, context, info) =>
          graph.resolve(db.user.find(id).optional(), { context, info }),
      ]),
    ),
  },
})

test("selects only the columns that the client asks for", async () => {
  const { result, statements } = await recordStatements(() =>
    client.request("{ user: all { name } }"),
  )
  expect(result).toEqual({ user: { name: "Alice" } })
  expect(statements).toHaveLength(1)
  expect(statements[0]).not.toContain("password")
})

test("resolves an object without columns", async () => {
  expect(await client.request("{ user: all { __typename } }")).toEqual({
    user: { __typename: "User" },
  })
  expect(await client.request("{ user: all(id: 3) { __typename } }")).toEqual({ user: null })
})

test("resolves renamed and computed fields", async () => {
  expect(await client.request("{ user: all { title upper_name posts_count } }")).toEqual({
    user: { title: "Alice", upper_name: "ALICE", posts_count: 3 },
  })
})

// A plain object inherits `constructor` from `Object.prototype`.
test("resolves a column named constructor of a table with named filters", async () => {
  const member = declareTable("user", {
    id: t.integer.primaryKey(),
    constructor: t.text.columnName("name"),
  })
  const memberDb = bindSchema(defineSchema({ member }), database)
  const graph = r.graph({
    User: r.table(memberDb.member, { modifiers: { first: query => query.limit(1) } }),
  })
  const client = createClient({
    typeDefs,
    resolvers: {
      Query: {
        all: (_parent, { id }, context, info) =>
          graph.resolve(memberDb.member.find(id), { context, info }),
      },
    },
  })
  expect(await client.request("{ user: all { constructor } }")).toEqual({
    user: { constructor: "Alice" },
  })
})

test("rejects a field without a column", async () => {
  await expect(client.request("{ all { missing } }")).rejects.toThrow(
    'Table user has no column "missing".',
  )
})

describe("access to fields", () => {
  test("resolves only the listed fields", async () => {
    expect(await client.request("{ user: listed { id name } }")).toEqual({
      user: { id: 1, name: "Alice" },
    })
    await expect(client.request("{ listed { password } }")).rejects.toThrow(
      "No field resolver defined for field User.password",
    )
    await expect(client.request("{ listed { constructor } }")).rejects.toThrow(
      "No field resolver defined for field User.constructor",
    )
  })

  test.each(["listed_and_all", "all_by_graph"])("resolves every field: %s", async name => {
    expect(await client.request(`{ user: ${name} { name password } }`)).toEqual({
      user: { name: "Alice", password: "secret 2" },
    })
  })

  test("requires the list when the graph does not allow every field", async () => {
    await expect(client.request("{ unlisted { id } }")).rejects.toThrow(
      "Resolver for type User must either allow all fields or specify options.fields.",
    )
  })
})
