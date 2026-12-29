import { describe, expect } from "bun:test"
import { setTimeout } from "node:timers/promises"

import * as r from "@kern-orm/graphql"

import type { ResolverContext } from "../setup"
import { createClient, db, test, useBlog } from "../setup"

useBlog()

const typeDefs = `
  type User {
    id: Int!
    name: String!
    # empty if not allowed
    password: String
    slow_name: String!
    loaded_names: String!
    summary: String!
    failing: String
    posts: [Post!]!
    mapped_posts: [Post!]!
    posts_page(cursor: String): PostPage!
    odd_posts: [Post!]!
    odd_posts_page(cursor: String): PostPage!
    loaded_posts_count: Int!
    failing_posts: [Post!]!
  }

  type Post {
    text: String!
    loaded_text: String
    author: User!
    editor: User
    editor_or_guest: User!
    # empty if not allowed
    private_author: User
  }

  type PostPage {
    nodes: [Post!]!
    cursor: String
  }

  type Query {
    users: [User!]!
    posts_page(cursor: String): PostPage!
    posts_custom_page(paginator: String!, empty: Boolean = false): PostPage!
    posts_edges: PostEdges!
    posts_of_transformed_tables: [Post!]!
  }

  type PostEdges { edges: [PostEdge!]! }
  type PostEdge { node: Post! }
`

/** Keeps the posts whose text ends with an odd number. */
const filterOddPosts = (posts: { text: string }[]) =>
  posts.filter(post => Number(post.text.at(-1)) % 2)

const graph = r.graph<ResolverContext>({
  User: r.table(db.user, {
    fields: {
      id: true,
      name: true,
      password: r.field({
        // The client may not select the ID.
        modify: query => query.select("id", "password"),
        transform: (password, user, { context }) =>
          context.userId === user.id ? password : undefined,
      }),
      slow_name: r.field({
        tableField: "name",
        async transform(name) {
          await setTimeout(5)
          return `slow ${name}`
        },
      }),
      loaded_names: r.field({
        tableField: "name",
        transform: (name, user) => [name, user.name, user.slow_name].join(),
      }),
      summary: r.field({
        tableField: "name",
        transform: (name, user) =>
          `${name}: ${user.posts_page.nodes.map((post: any) => post.text).join()}`,
      }),
      failing: r.field({
        tableField: "name",
        transform() {
          throw new Error("Transform failed.")
        },
      }),
      posts: r.relation({ modify: query => query.orderBy("text") }),
      mapped_posts: r.relation({
        tableField: "posts",
        modify: query =>
          query.orderBy("text").map((post: any) => ({ ...post, loaded_text: post.text })),
      }),
      posts_page: r.page(r.cursor({ fields: ["text"], take: 2 }), { tableField: "posts" }),
      odd_posts: r.relation({
        tableField: "posts",
        modify: query => query.orderBy("text"),
        async transform(posts) {
          await setTimeout(1)
          return filterOddPosts(posts)
        },
      }),
      odd_posts_page: r.page(r.cursor({ fields: ["text"], take: 2 }), {
        tableField: "posts",
        transform: page => ({ ...page, nodes: filterOddPosts(page.nodes) }),
      }),
      loaded_posts_count: r.field({
        tableField: "id",
        transform: (_id, user) => user.odd_posts.length,
      }),
      failing_posts: r.relation({
        tableField: "posts",
        transform() {
          throw new Error("Transform failed.")
        },
      }),
    },
  }),
  Post: r.table(db.post, {
    fields: {
      // The delay differs between posts, so that the transforms finish out of order.
      // The prefix moves the value after all loaded ones, so that a page fails to continue from the transformed value.
      text: r.field({
        async transform(text) {
          await setTimeout(text.endsWith("1") ? 10 : 1)
          return `z-${text}`
        },
      }),
      // Set by the callback of `mapped_posts`.
      loaded_text: query => query,
      author: true,
      editor: true,
      editor_or_guest: r.relation({
        tableField: "editor",
        transform: editor => editor ?? { name: "Guest" },
      }),
      private_author: r.relation({
        tableField: "author",
        transform: (author, _post, { context }) => (context.userId ? author : null),
      }),
    },
  }),
})

const graphOfTransformedTables = r.graph({
  User: r.table(db.user, {
    async transform(user) {
      await setTimeout(1)
      user.name = `table ${user.name}`
    },
  }),
  Post: r.table(db.post, {
    transform(post) {
      post.text = `table ${post.text}`
    },
  }),
})

const customPaginators: Record<string, r.RootPaginator<ResolverContext>["paginate"]> = {
  "transforms the query": query => query.transform(nodes => ({ nodes })),
  "runs the query": async query => ({ nodes: await query }),
  "maps and runs the query": async query => ({
    nodes: await query.map(post => ({ ...post })),
  }),
}

const client = createClient({
  typeDefs,
  resolvers: {
    Query: {
      users: (_parent, _args, context, info) =>
        graph.resolve(db.user.orderBy("id"), { context, info }),
      posts_page: (_parent, _args, context, info) =>
        graph.resolvePage(db.post, r.cursor({ fields: ["text"], take: 2 }), { context, info }),
      posts_custom_page: (_parent, { paginator, empty }, context, info) =>
        graph.resolvePage(
          db.post.where({ authorId: empty ? 0 : 1 }).orderBy("text"),
          { path: ["nodes"], paginate: customPaginators[paginator]! },
          { context, info },
        ),
      posts_edges: (_parent, _args, context, info) =>
        graph.resolvePage(
          db.post.where({ authorId: 1 }).orderBy("text"),
          {
            path: ["edges", "node"],
            paginate: query =>
              query.transform((nodes: any[]) => ({ edges: nodes.map(node => ({ node })) })),
          },
          { context, info },
        ),
      posts_of_transformed_tables: (_parent, _args, context, info) =>
        graphOfTransformedTables.resolve(db.post.orderBy("text"), { context, info }),
    },
  },
})

describe("transform of a field", () => {
  test("reads the context and the object", async () => {
    const query = "{ users { name password } }"
    expect(await client.request(query)).toEqual({
      users: [
        { name: "Alice", password: null },
        { name: "Bob", password: null },
      ],
    })
    expect(await client.request(query, {}, { userId: 2 })).toEqual({
      users: [
        { name: "Alice", password: null },
        { name: "Bob", password: "secret 1" },
      ],
    })
  })

  test("runs in relations", async () => {
    expect(
      await client.request(
        "{ users { posts { text author { password slow_name } editor { slow_name } } } }",
      ),
    ).toEqual({
      users: ["Alice", "Bob"].map(name => ({
        posts: [1, 2, 3].map(n => ({
          text: `z-${name[0]!.toLowerCase()}${n}`,
          author: { password: null, slow_name: `slow ${name}` },
          editor: name === "Alice" && n === 1 ? { slow_name: "slow Bob" } : null,
        })),
      })),
    })
  })

  test("runs in pages, whose cursors keep the loaded values", async () => {
    const query = `
      query ($cursor: String) {
        page: posts_page(cursor: $cursor) { nodes { text author { slow_name } } cursor }
      }
    `
    const author = { slow_name: "slow Alice" }
    const { page: page1 } = await client.request(query)
    expect(page1.nodes).toEqual([
      { text: "z-a1", author },
      { text: "z-a2", author },
    ])
    const { page: page2 } = await client.request(query, { cursor: page1.cursor })
    expect(page2.nodes).toEqual([
      { text: "z-a3", author },
      { text: "z-b1", author: { slow_name: "slow Bob" } },
    ])
  })

  test("runs after map of the query, which receives the loaded values", async () => {
    const { users } = await client.request("{ users { mapped_posts { text loaded_text } } }")
    expect(users[0].mapped_posts).toEqual(
      ["a1", "a2", "a3"].map(text => ({ text: `z-${text}`, loaded_text: text })),
    )
  })

  test.each([
    ["before", "posts_page { nodes { text } cursor } summary"],
    ["after", "summary posts_page { nodes { text } cursor }"],
  ])("reads a page with transformed nodes, selected %s the field", async (_order, selection) => {
    const { users } = await client.request(`{ users { ${selection} } }`)
    expect(users).toEqual([
      {
        summary: "Alice: z-a1,z-a2",
        posts_page: { nodes: [{ text: "z-a1" }, { text: "z-a2" }], cursor: expect.any(String) },
      },
      {
        summary: "Bob: z-b1,z-b2",
        posts_page: { nodes: [{ text: "z-b1" }, { text: "z-b2" }], cursor: expect.any(String) },
      },
    ])
  })

  test.each(["loaded_names name slow_name", "slow_name name loaded_names"])(
    "reads the loaded values of other fields: %s",
    async selection => {
      const { users } = await client.request(`{ users { ${selection} } }`)
      expect(users[0]).toEqual({
        loaded_names: "Alice,Alice,Alice",
        name: "Alice",
        slow_name: "slow Alice",
      })
    },
  )

  test.each([
    "{ users { failing slow_name } }",
    "{ users { posts { author { failing slow_name } } } }",
    "{ posts_page { nodes { author { failing } } } }",
  ])("rejects with its error: %s", async query => {
    await expect(client.request(query)).rejects.toThrow("Transform failed.")
  })
})

describe("transform of a relation", () => {
  test("replaces the related objects, which are already transformed", async () => {
    expect(await client.request("{ users { odd_posts { text } } }")).toEqual({
      users: ["a", "b"].map(letter => ({
        odd_posts: [{ text: `z-${letter}1` }, { text: `z-${letter}3` }],
      })),
    })
  })

  test("receives null without a related object", async () => {
    const { users } = await client.request("{ users { posts { editor_or_guest { name } } } }")
    expect(users[0].posts).toEqual(
      ["Bob", "Guest", "Guest"].map(name => ({ editor_or_guest: { name } })),
    )
  })

  test("reads the context", async () => {
    const query = "{ users { posts { private_author { name } } } }"
    const { users: users1 } = await client.request(query)
    expect(users1[0].posts[0]).toEqual({ private_author: null })
    const { users: users2 } = await client.request(query, {}, { userId: 1 })
    expect(users2[0].posts[0]).toEqual({ private_author: { name: "Alice" } })
  })

  test("replaces a page, whose cursor stays the same", async () => {
    const query = `
      query ($cursor: String) {
        users { page: odd_posts_page(cursor: $cursor) { nodes { text } cursor } }
      }
    `
    const { users: users1 } = await client.request(query)
    expect(users1[0].page).toEqual({ nodes: [{ text: "z-a1" }], cursor: expect.any(String) })
    const { users: users2 } = await client.request(query, { cursor: users1[0].page.cursor })
    expect(users2[0].page).toEqual({ nodes: [{ text: "z-a3" }], cursor: null })
  })

  test.each(["loaded_posts_count odd_posts { text }", "odd_posts { text } loaded_posts_count"])(
    "leaves the loaded value to transforms of other fields: %s",
    async selection => {
      const { users } = await client.request(`{ users { ${selection} } }`)
      expect(users[0].loaded_posts_count).toBe(3)
      expect(users[0].odd_posts).toHaveLength(2)
    },
  )

  test("rejects with its error", async () => {
    await expect(client.request("{ users { failing_posts { text } } }")).rejects.toThrow(
      "Transform failed.",
    )
  })
})

test("transform of a table runs in relations", async () => {
  const { posts } = await client.request(
    "{ posts: posts_of_transformed_tables { text author { name } } }",
  )
  expect(posts[0]).toEqual({ text: "table a1", author: { name: "table Alice" } })
})

describe("custom paginator", () => {
  test.each(Object.keys(customPaginators))("that %s", async paginator => {
    const query = `
      query ($paginator: String!, $empty: Boolean!) {
        page: posts_custom_page(paginator: $paginator, empty: $empty) {
          nodes { text author { slow_name } }
        }
      }
    `
    expect(await client.request(query, { paginator, empty: false })).toEqual({
      page: {
        nodes: ["z-a1", "z-a2", "z-a3"].map(text => ({
          text,
          author: { slow_name: "slow Alice" },
        })),
      },
    })
    expect(await client.request(query, { paginator, empty: true })).toEqual({
      page: { nodes: [] },
    })
  })

  test("with nodes inside a list", async () => {
    expect(await client.request("{ posts_edges { edges { node { text } } } }")).toEqual({
      posts_edges: { edges: ["z-a1", "z-a2", "z-a3"].map(text => ({ node: { text } })) },
    })
  })
})
