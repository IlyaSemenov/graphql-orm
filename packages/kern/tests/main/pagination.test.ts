import { describe, expect } from "bun:test"

import * as r from "@kern-orm/graphql"

import { createClient, db, recordStatements, test, useBlog } from "../setup"

useBlog()

const typeDefs = `
  type User {
    name: String!
    posts_page(cursor: String, take: Int): PostPage!
    latest_posts: PostPage!
  }

  type Post {
    id: Int!
    text: String!
    rating: Int
    author: User!
  }

  type PostPage {
    nodes: [Post!]!
    cursor: String
  }

  type Query {
    users: [User!]!
    posts(cursor: String, take: Int): PostPage!
    posts_by_rating(cursor: String): PostPage!
    posts_by_author(cursor: String): PostPage!
    posts_without_order: PostPage!
  }
`

const graph = r.graph({
  User: r.table(db.user, {
    fields: {
      name: true,
      posts_page: r.page(r.cursor({ fields: ["id"], take: 2 }), { tableField: "posts" }),
      latest_posts: r.page(r.cursor({ take: 1 }), {
        tableField: "posts",
        modify: query => query.orderBy({ id: "desc" }),
      }),
    },
  }),
  Post: r.table(db.post),
})

const client = createClient({
  typeDefs,
  resolvers: {
    Query: {
      users: (_parent, _args, context, info) =>
        graph.resolve(db.user.orderBy("id"), { context, info }),
      posts: (_parent, _args, context, info) =>
        graph.resolvePage(db.post, r.cursor({ fields: ["-id"], take: 4 }), { context, info }),
      posts_by_rating: (_parent, _args, context, info) =>
        graph.resolvePage(
          db.post.orderBy({ rating: "desc nulls last" }, "id"),
          r.cursor({ take: 1 }),
          { context, info },
        ),
      posts_by_author: (_parent, _args, context, info) =>
        graph.resolvePage(
          db.post.orderBy({ authorId: "desc" }),
          r.cursor({ fields: ["-id"], take: 2 }),
          { context, info },
        ),
      posts_without_order: (_parent, _args, context, info) =>
        graph.resolvePage(db.post, r.cursor(), { context, info }),
    },
  },
})

/** Loads every page of a field of `Query` and returns the IDs of the nodes of each. */
async function loadPages(field: string) {
  const pages: number[][] = []
  let cursor: string | null = null
  do {
    const { page }: any = await client.request(
      `query ($cursor: String) { page: ${field}(cursor: $cursor) { nodes { id } cursor } }`,
      { cursor },
    )
    pages.push(page.nodes.map((node: { id: number }) => node.id))
    cursor = page.cursor
  } while (cursor)
  return pages
}

describe("root page", () => {
  test("continues from the cursor of the previous page", async () => {
    expect(await loadPages("posts")).toEqual([
      [6, 5, 4, 3],
      [2, 1],
    ])
  })

  test("keeps the order of the query, including the placement of NULL", async () => {
    expect(await loadPages("posts_by_rating")).toEqual([[1], [4], [2], [5], [3], [6]])
  })

  test("adds the fields of the cursor to the order of the query", async () => {
    expect(await loadPages("posts_by_author")).toEqual([
      [6, 4],
      [2, 5],
      [3, 1],
    ])
  })

  test("takes the page size of the client", async () => {
    const { posts } = await client.request("{ posts(take: 1) { nodes { id } cursor } }")
    expect(posts).toEqual({ nodes: [{ id: 6 }], cursor: expect.any(String) })
  })

  test("loads the cursor without the nodes", async () => {
    const { posts } = await client.request("{ posts { cursor } }")
    const { posts: withNodes } = await client.request("{ posts { nodes { text } cursor } }")
    expect(posts).toEqual({ cursor: withNodes.cursor })
  })

  test("rejects a query without an order", async () => {
    await expect(client.request("{ posts_without_order { cursor } }")).rejects.toThrow()
  })

  test("rejects a malformed cursor", async () => {
    await expect(client.request('{ posts(cursor: "1") { cursor } }')).rejects.toThrow(
      "Invalid pagination cursor",
    )
  })
})

describe("relation page", () => {
  test("gives each parent a page of its own in one statement", async () => {
    const { result, statements } = await recordStatements(() =>
      client.request("{ users { name posts_page { nodes { text author { name } } cursor } } }"),
    )
    expect(result).toEqual({
      users: [
        { name: "Alice", texts: ["a1", "a2"] },
        { name: "Bob", texts: ["b1", "b2"] },
      ].map(({ name, texts }) => ({
        name,
        posts_page: {
          nodes: texts.map(text => ({ text, author: { name } })),
          cursor: expect.any(String),
        },
      })),
    })
    expect(statements).toHaveLength(1)

    for (const [index, id] of [5, 6].entries()) {
      const { users } = await client.request(
        `query ($cursor: String) { users { posts_page(cursor: $cursor) { nodes { id } cursor } } }`,
        { cursor: result.users[index].posts_page.cursor },
      )
      expect(users[index].posts_page).toEqual({ nodes: [{ id }], cursor: null })
    }
  })

  test("loads pages in the nodes of pages", async () => {
    const { users } = await client.request(
      "{ users { posts_page(take: 1) { nodes { author { posts_page { nodes { text } } } } } } }",
    )
    expect(users).toEqual(
      ["a", "b"].map(letter => ({
        posts_page: {
          nodes: [
            { author: { posts_page: { nodes: [{ text: `${letter}1` }, { text: `${letter}2` }] } } },
          ],
        },
      })),
    )
  })

  test("applies modify before the page", async () => {
    expect(await client.request("{ users { latest_posts { nodes { text } } } }")).toEqual({
      users: [
        { latest_posts: { nodes: [{ text: "a3" }] } },
        { latest_posts: { nodes: [{ text: "b3" }] } },
      ],
    })
  })

  test("rejects a paginator that returns a promise", async () => {
    const page = r.page(
      {
        path: ["nodes"],
        async paginate() {
          throw new Error("Paginator failed.")
        },
      },
      { tableField: "posts" },
    )
    const invalidGraph = r.graph({
      User: r.table(db.user, { fields: { posts_page: page } }),
      Post: r.table(db.post),
    })
    const invalidClient = createClient({
      typeDefs,
      resolvers: {
        Query: {
          users: (_parent, _args, context, info) =>
            invalidGraph.resolve(db.user, { context, info }),
        },
      },
    })
    // An unhandled rejection of the paginator would fail the test too.
    await expect(invalidClient.request("{ users { posts_page { cursor } } }")).rejects.toThrow(
      "A paginator of a relation must return a query rather than a promise.",
    )
  })
})
