import { expect, test } from "bun:test"
import { setTimeout } from "node:timers/promises"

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

  relations = {
    posts: this.hasMany(() => PostTable, {
      columns: ["id"],
      references: ["author_id"],
    }),
  }
}

class PostTable extends BaseTable {
  readonly table = "post"

  columns = this.setColumns(t => ({
    id: t.identity().primaryKey(),
    text: t.text(),
    author_id: t.integer().nullable(),
  }))

  relations = {
    author: this.belongsTo(() => UserTable, {
      columns: ["author_id"],
      references: ["id"],
    }),
  }
}

const db = await createDb({
  user: UserTable,
  post: PostTable,
})

await db.$query`
  create table "user" (
    id serial primary key,
    name varchar(100) not null
  );
  create table post (
    id serial primary key,
    text text not null,
    author_id integer
  );
`

const schema = gql`
  type User {
    id: Int!
    name: String!
    posts: [Post!]!
    loaded_post_count: Int!
    failing_posts: [Post!]!
    posts_page(cursor: String): PostPage!
  }

  type Post {
    id: Int!
    text: String!
    # null if not allowed
    author: User
    author_or_guest: User!
  }

  type PostPage {
    nodes: [Post!]!
    cursor: String
  }

  type Query {
    user(id: Int!): User
    users: [User!]!
    posts: [Post!]!
  }
`

const graph = r.graph<{ userId: string }>({
  User: r.table(db.user, {
    fields: {
      id: true,
      name: true,
      posts: r.relation({
        modify: query => query.order("text"),
        async transform(posts, user) {
          await setTimeout(1)
          return posts.filter((post: any) => !post.text.endsWith(`hidden from ${user.name}>`))
        },
      }),
      loaded_post_count: r.field({
        tableField: "name",
        transform: (_name, user) => user.posts.length,
      }),
      failing_posts: r.relation({
        tableField: "posts",
        transform() {
          throw new Error("Transform failed.")
        },
      }),
      posts_page: r.page(r.cursor({ fields: ["text"], take: 2 }), {
        tableField: "posts",
        transform: (page, user) => ({
          ...page,
          nodes: page.nodes.filter((post: any) => !post.text.endsWith(`hidden from ${user.name}>`)),
        }),
      }),
    },
  }),
  Post: r.table(db.post, {
    fields: {
      id: true,
      text: r.field({ transform: text => `<${text}>` }),
      author: r.relation({
        transform: (author, _post, { context }) => (context.userId ? author : null),
      }),
      author_or_guest: r.relation({
        tableField: "author",
        transform: author => (author === undefined ? { name: "Guest", posts: [] } : author),
      }),
    },
  }),
})

const resolvers: Resolvers = {
  Query: {
    async user(_parent, { id }, context, info) {
      return await graph.resolve(db.user.findOptional(id), { context, info })
    },
    async users(_parent, _args, context, info) {
      return await graph.resolve(db.user.order("id"), { context, info })
    },
    async posts(_parent, _args, context, info) {
      return await graph.resolve(db.post.order("id"), { context, info })
    },
  },
}

const client = await createClient({ typeDefs: schema, resolvers })

await db.user.createMany([{ name: "Alice" }, { name: "Bob" }, { name: "Charlie" }])
await db.post.createMany([
  { author_id: 1, text: "a1" },
  { author_id: 1, text: "a2 hidden from Alice" },
  { author_id: 1, text: "a3" },
  { author_id: 1, text: "a4" },
  { author_id: 2, text: "b1 hidden from Alice" },
  { author_id: null, text: "c1" },
])

test("transform of a to-many relation", async () => {
  expect(
    await client.request(gql`
      {
        users {
          name
          posts {
            text
          }
        }
      }
    `),
  ).toEqual({
    users: [
      { name: "Alice", posts: [{ text: "<a1>" }, { text: "<a3>" }, { text: "<a4>" }] },
      { name: "Bob", posts: [{ text: "<b1 hidden from Alice>" }] },
      { name: "Charlie", posts: [] },
    ],
  })
})

test("transform of a to-one relation by the GraphQL context", async () => {
  const query = gql`
    {
      posts {
        author {
          name
        }
      }
    }
  `
  expect(await client.request(query, undefined, { user_id: "1" })).toEqual({
    posts: [
      ...["Alice", "Alice", "Alice", "Alice", "Bob"].map(name => ({ author: { name } })),
      { author: null },
    ],
  })
  expect(await client.request(query)).toEqual({
    posts: Array.from({ length: 6 }, () => ({ author: null })),
  })
})

test("transform of an absent related object", async () => {
  expect(
    await client.request(gql`
      {
        posts {
          author_or_guest {
            name
          }
        }
      }
    `),
  ).toEqual({
    posts: ["Alice", "Alice", "Alice", "Alice", "Bob", "Guest"].map(name => ({
      author_or_guest: { name },
    })),
  })
})

test("transform of a nested relation", async () => {
  const { posts } = await client.request<any>(gql`
    {
      posts {
        author_or_guest {
          name
          posts {
            text
          }
        }
      }
    }
  `)
  expect(posts[0]).toEqual({
    author_or_guest: {
      name: "Alice",
      posts: [{ text: "<a1>" }, { text: "<a3>" }, { text: "<a4>" }],
    },
  })
  expect(posts[5]).toEqual({ author_or_guest: { name: "Guest", posts: [] } })
})

test("transform of a paginated relation", async () => {
  const query = gql`
    query ($cursor: String) {
      user(id: 1) {
        name
        posts_page(cursor: $cursor) {
          nodes {
            text
          }
          cursor
        }
      }
    }
  `
  const page1 = await client.request<any>(query)
  expect(page1).toEqual({
    user: {
      name: "Alice",
      posts_page: { nodes: [{ text: "<a1>" }], cursor: expect.any(String) },
    },
  })
  // The cursor points past the last post of the original page, even though the transform removed it.
  const page2 = await client.request<any>(query, { cursor: page1.user.posts_page.cursor })
  expect(page2.user.posts_page).toEqual({
    nodes: [{ text: "<a3>" }, { text: "<a4>" }],
    cursor: null,
  })
})

test.each(["loaded_post_count posts { text }", "posts { text } loaded_post_count"])(
  "field transform reads the loaded relation in either selection order: %s",
  async selection => {
    const { user } = await client.request<any>(`{ user(id: 1) { name ${selection} } }`)
    expect(user).toEqual({
      name: "Alice",
      loaded_post_count: 4,
      posts: [{ text: "<a1>" }, { text: "<a3>" }, { text: "<a4>" }],
    })
  },
)

test("error in a relation transform", async () => {
  await expect(
    client.request(gql`
      {
        users {
          failing_posts {
            id
          }
        }
      }
    `),
  ).rejects.toThrow("Transform failed.")
})
