import { describe, expect } from "bun:test"

import * as r from "@kern-orm/graphql"

import { createClient, db, recordStatements, test, useBlog } from "../setup"

useBlog()

const typeDefs = `
  type User {
    id: Int!
    name: String!
    loud_name: String!
    posts(newest_first: Boolean): [Post!]!
    posts_page(take: Int): PostPage!
  }

  type Post {
    id: Int!
    text: String!
    author: User!
  }

  type PostPage {
    nodes: [Post!]!
    cursor: String
  }

  type Query {
    user(id: Int!): User
  }
`

const graph = r.graph({
  User: r.table(db.user, {
    fields: {
      id: true,
      name: true,
      loud_name: r.field({ tableField: "name", transform: name => `${name}!` }),
      posts: r.relation({
        modify: (query, { tree }) => query.orderBy({ id: tree.args.newest_first ? "desc" : "asc" }),
      }),
      posts_page: r.page(r.cursor({ fields: ["id"], take: 2 }), { tableField: "posts" }),
    },
  }),
  Post: r.table(db.post),
})

const client = createClient({
  typeDefs,
  resolvers: {
    Query: {
      user: (_parent, { id }, context, info) =>
        graph.resolve(db.user.find(id).optional(), { context, info }),
    },
  },
})

describe("selections with the same arguments", () => {
  test("of a field", async () => {
    expect(
      await client.request("{ user(id: 1) { name title: name loud_name loud_title: loud_name } }"),
    ).toEqual({
      user: { name: "Alice", title: "Alice", loud_name: "Alice!", loud_title: "Alice!" },
    })
  })

  test("of a relation, with different fields under one response name", async () => {
    const { result, statements } = await recordStatements(() =>
      client.request(`{
        user(id: 1) {
          posts { value: id author { value: id } }
          articles: posts { value: text author { value: name } }
        }
      }`),
    )
    expect(result).toEqual({
      user: {
        posts: [1, 3, 5].map(id => ({ value: id, author: { value: 1 } })),
        articles: ["a1", "a2", "a3"].map(text => ({ value: text, author: { value: "Alice" } })),
      },
    })
    expect(statements).toHaveLength(1)
  })

  test("of a page and its nodes", async () => {
    expect(
      await client.request(`{
        user(id: 1) {
          posts_page { nodes { id } }
          articles: posts_page { items: nodes { text } cursor }
        }
      }`),
    ).toEqual({
      user: {
        posts_page: { nodes: [{ id: 1 }, { id: 3 }] },
        articles: { items: [{ text: "a1" }, { text: "a2" }], cursor: expect.any(String) },
      },
    })
  })
})

test.each([
  ["posts", "a: posts { id } b: posts(newest_first: true) { id }"],
  ["posts_page", "a: posts_page { cursor } b: posts_page(take: 1) { cursor }"],
])("rejects selections of %s with different arguments", async (field, selection) => {
  await expect(client.request(`{ user(id: 1) { ${selection} } }`)).rejects.toThrow(
    `Selecting ${field} of table user several times with different arguments is not supported.`,
  )
})
