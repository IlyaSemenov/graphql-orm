import { describe, expect } from "bun:test"

import * as r from "@kern-orm/graphql"

import { createClient, db, recordStatements, test, useBlog } from "../setup"

useBlog()

const typeDefs = `
  type User {
    id: Int!
    name: String!
    posts: [Post!]!
    articles(newest_first: Boolean): [Post!]!
    latest_post: Post
    misnamed: [Post!]!
  }

  type Post {
    id: Int!
    text: String!
    author: User!
    editor: User
    tags: [Tag!]!
  }

  type Tag {
    name: String!
    posts: [Post!]!
  }

  type Query {
    user(id: Int!): User
    posts: [Post!]!
    tags: [Tag!]!
  }
`

const graph = r.graph(
  {
    User: r.table(db.user, {
      fields: {
        posts: r.relation({ modify: query => query.orderBy("id") }),
        articles: r.relation({
          tableField: "posts",
          modify: (query, { tree }) =>
            query.orderBy({ id: tree.args.newest_first ? "desc" : "asc" }),
        }),
        latest_post: r.relation({
          tableField: "posts",
          modify: query => query.orderBy({ id: "desc" }).take().nullable(),
        }),
        // @ts-expect-error a column is not a relation
        misnamed: r.relation({ tableField: "name" }),
      },
    }),
    Post: r.table(db.post, {
      fields: { tags: r.relation({ modify: query => query.orderBy("id") }) },
    }),
    Tag: r.table(db.tag, {
      fields: { posts: r.relation({ modify: query => query.orderBy("id") }) },
    }),
  },
  { allowAllFields: true },
)

const client = createClient({
  typeDefs,
  resolvers: {
    Query: {
      user: (_parent, { id }, context, info) =>
        graph.resolve(db.user.find(id).optional(), { context, info }),
      posts: (_parent, _args, context, info) =>
        graph.resolve(db.post.where({ id: 1 }), { context, info }),
      tags: (_parent, _args, context, info) =>
        graph.resolve(db.tag.orderBy("id"), { context, info }),
    },
  },
})

test("loads nested relations in one statement", async () => {
  const { result, statements } = await recordStatements(() =>
    client.request(`
      {
        user(id: 1) {
          name
          posts {
            ...PostFields
            # Each selection set must expand PostFields, even when the outer posts already used it.
            author { posts { ...PostFields } }
          }
        }
      }
      fragment PostFields on Post { id text }
    `),
  )

  const posts = [
    { id: 1, text: "a1" },
    { id: 3, text: "a2" },
    { id: 5, text: "a3" },
  ]
  expect(result).toEqual({
    user: { name: "Alice", posts: posts.map(post => ({ ...post, author: { posts } })) },
  })
  expect(statements).toHaveLength(1)
})

test("follows the same relations many times", async () => {
  const { posts } = await client.request(
    "{ posts { author { articles { author { articles { author { articles { id } } } } } } } }",
  )
  const articles = [{ id: 1 }, { id: 3 }, { id: 5 }]
  const nest = (value: object[]) => value.map(() => ({ author: { articles: value } }))
  expect(posts).toEqual([
    {
      author: {
        articles: articles.map(() => ({ author: { articles: nest(articles) } })),
      },
    },
  ])
})

test("gives null for an optional relation without a record", async () => {
  expect(await client.request("{ user(id: 1) { articles { editor { name } } } }")).toEqual({
    user: { articles: [{ editor: { name: "Bob" } }, { editor: null }, { editor: null }] },
  })
})

test("loads relations through a join table", async () => {
  expect(await client.request("{ tags { name posts { id tags { name } } } }")).toEqual({
    tags: [
      {
        name: "News",
        posts: [
          { id: 1, tags: [{ name: "News" }, { name: "Economy" }] },
          { id: 2, tags: [{ name: "News" }] },
        ],
      },
      { name: "Economy", posts: [{ id: 1, tags: [{ name: "News" }, { name: "Economy" }] }] },
    ],
  })
})

describe("r.relation", () => {
  test("changes the query by the arguments of the field", async () => {
    expect(await client.request("{ user(id: 1) { articles(newest_first: true) { id } } }")).toEqual(
      {
        user: { articles: [{ id: 5 }, { id: 3 }, { id: 1 }] },
      },
    )
    expect(await client.request("{ user(id: 1) { articles { id } } }")).toEqual({
      user: { articles: [{ id: 1 }, { id: 3 }, { id: 5 }] },
    })
  })

  test("takes one of many records", async () => {
    expect(await client.request("{ user(id: 1) { latest_post { text } } }")).toEqual({
      user: { latest_post: { text: "a3" } },
    })
  })

  test("rejects a name that is not a relation", async () => {
    await expect(client.request("{ user(id: 1) { misnamed { id } } }")).rejects.toThrow(
      'Table user has no relation "name".',
    )
  })
})
