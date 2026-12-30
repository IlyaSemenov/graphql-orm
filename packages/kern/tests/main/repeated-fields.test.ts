import { expect } from "bun:test"

import * as r from "@kern-orm/graphql"

import { Options, testRepeatedFields } from "../../../base/tests/repeated-fields"
import { createClient, db, recordStatements, test, testTransaction, useBlog } from "../setup"

useBlog()

const graph = r.graph({
  User: r.table(db.user, {
    allowAllFields: true,
    fields: {
      greeting: r.field({
        tableField: "name",
        transform: (name, _user, { tree }) => `${tree.args.word}, ${name}`,
      }),
      loud_name: r.field({ tableField: "name", transform: name => name.toUpperCase() }),
      signed_name: r.field({
        tableField: "name",
        transform: (_name, user, { tree }) => `${user.loud_name}${tree.args.sign}`,
      }),
      options: r.field({
        tableField: "name",
        transform: (_name, _user, { tree }) => new Options(tree.args),
      }),
      avatar: "name",
      styled_avatar: r.field({
        tableField: "name",
        transform: (name, _user, { tree }) => (tree.args.loud ? name.toUpperCase() : name),
      }),
      upper_name: query => query.select(user => ({ upper_name: user.name.upper() })),
      posts_count: (query, { tree }) =>
        query.select(user => ({
          posts_count: user.posts.where(post => post.id.gte(Number(tree.args.min_id))).count(),
        })),
      posts: r.relation({
        filters: true,
        modify: (query, { tree }) => query.orderBy({ id: tree.args.newest_first ? "desc" : "asc" }),
      }),
      wrapped_posts: (query, context) =>
        r.relation({ tableField: "posts", filters: true })(query, context),
      labeled_posts: r.relation({
        tableField: "posts",
        modify: query => query.orderBy("id"),
        transform: (posts, _user, { tree }) =>
          posts.map((post: any) => ({ ...post, text: `${tree.args.label} ${post.text}` })),
      }),
      posts_page: r.page(r.cursor({ fields: ["id"], take: 2 }), {
        tableField: "posts",
        filters: true,
        transform: (page, _user, { tree }) => ({
          ...page,
          title: `${page.nodes.length} of ${tree.args.take ?? "default"}`,
        }),
      }),
      loaded_posts_count: r.field({
        tableField: "id",
        transform: (_id, user) => user.posts.length,
      }),
      resolved_posts_count: query => query,
    },
  }),
  Post: r.table(db.post, {
    allowAllFields: true,
    fields: { author: r.relation({ filters: true }) },
  }),
})

testRepeatedFields({
  runsTransformsConcurrently: true,
  resolvers: {
    user: (id, info) =>
      testTransaction(() => graph.resolve(db.user.find(id).optional(), { context: {}, info })),
    users: info =>
      testTransaction(() => graph.resolve(db.user.orderBy("id"), { context: {}, info })),
  },
})

test("relations and pages under a list load in one statement", async () => {
  const client = createClient({
    typeDefs: `
      scalar Filter
      type Query { users: [User!]! }
      type User {
        posts(filter: Filter): [Post!]!
        posts_page(take: Int): PostPage!
      }
      type Post { id: Int! }
      type PostPage { nodes: [Post!]! }
    `,
    resolvers: {
      Query: {
        users: (_parent, _args, context, info) =>
          graph.resolve(db.user.orderBy("id"), { context, info }),
      },
    },
  })
  const { result, statements } = await recordStatements(() =>
    client.request(`{
      users {
        a: posts(filter: { id__lt: 3 }) { id }
        b: posts(filter: { id__gt: 4 }) { id }
        page1: posts_page(take: 1) { nodes { id } }
        page2: posts_page { nodes { id } }
      }
    }`),
  )
  expect(result).toEqual({
    users: [
      {
        a: [{ id: 1 }],
        b: [{ id: 5 }],
        page1: { nodes: [{ id: 1 }] },
        page2: { nodes: [{ id: 1 }, { id: 3 }] },
      },
      {
        a: [{ id: 2 }],
        b: [{ id: 6 }],
        page1: { nodes: [{ id: 2 }] },
        page2: { nodes: [{ id: 2 }, { id: 4 }] },
      },
    ],
  })
  expect(statements).toHaveLength(1)
})
