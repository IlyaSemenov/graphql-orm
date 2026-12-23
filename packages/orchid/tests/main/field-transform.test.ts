import { expect, test } from "bun:test"
import { setTimeout } from "node:timers/promises"

import gql from "graphql-tag"
import * as r from "orchid-graphql"
import type { Query } from "orchid-orm"

import type { Resolvers } from "../setup"
import { BaseTable, createClient, createDb } from "../setup"

class UserTable extends BaseTable {
  readonly table = "user"

  columns = this.setColumns(t => ({
    id: t.identity().primaryKey(),
    name: t.text(),
    password: t.text(),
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
    author_id: t.integer(),
  }))

  relations = {
    author: this.belongsTo(() => UserTable, {
      required: true,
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
    name varchar(100) not null,
    password varchar(32) not null
  );
  create table post (
    id serial primary key,
    text text not null,
    author_id integer not null
  );
`

const schema = gql`
  type User {
    id: Int!
    name: String!
    # empty if not allowed
    password: String
    masked_name: String!
    masked_name_copy: String!
    slow_name: String!
    loaded_names: String!
    summary: String!
    failing: String
    posts: [Post!]!
    posts_page(cursor: String): PostPage!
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
    users: [User!]!
    posts: [Post!]!
    posts_page(cursor: String): PostPage!
    posts_page_by_author(cursor: String): PostPage!
    posts_custom_page(paginator: String!, source: String): PostPage!
    posts_of_transformed_tables: [Post!]!
  }
`

const maskedName = r.field({ tableField: "name", transform: () => "***" })

const graph = r.graph<{ userId: string }>({
  User: r.table(db.user, {
    fields: {
      id: true,
      name: true,
      password: r.field({
        transform(password, user, { context }) {
          if (context.userId && context.userId === user.id) {
            return password
          } else {
            return undefined
          }
        },
      }),
      masked_name: (query, context) =>
        maskedName(query, context).transform((users: any) => {
          for (const user of Array.isArray(users) ? users : [users]) {
            user.masked_name_copy = user.masked_name
          }
          return users
        }),
      // Set by the transform of masked_name.
      masked_name_copy: query => query,
      slow_name: r.field({
        tableField: "name",
        async transform(name) {
          await setTimeout(5)
          return `slow ${name}`
        },
      }),
      loaded_names: r.field({
        tableField: "name",
        transform: (name, user) => [name, user.name, user.slow_name, user.masked_name].join(),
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
      posts: r.relation({ modify: query => query.order("text") }),
      posts_page: r.page(r.cursor({ fields: ["text"], take: 2 }), { tableField: "posts" }),
    },
  }),
  Post: r.table(db.post, {
    fields: {
      id: true,
      // The delay differs between posts, so that the transforms finish out of order.
      // The prefix moves the value after all loaded ones, so that a page fails to continue from the transformed value.
      text: r.field({
        async transform(text) {
          await setTimeout(text.endsWith("1") ? 10 : 1)
          return `z-${text}`
        },
      }),
      author: true,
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

const postSources: Record<string, Query> = {
  all: db.post.order("text"),
  // Hooks change a query by replacing its data.
  "changed by a hook": db.post.order("text").beforeQuery(query => {
    query.q = query.where({ text: "a2" }).q
  }),
  none: db.post.none(),
}

const customPaginators: Record<string, (query: any) => any> = {
  "transforms the query": query =>
    query.transform((posts: any[]) => ({ nodes: posts.slice(0, 2) })),
  "runs the query": async query => ({ nodes: await query.limit(2) }),
  "transforms and runs the query": async query =>
    query.transform((posts: any[]) => ({ nodes: posts.slice(0, 2) })),
  "maps and runs the query": async query => ({
    nodes: await query.limit(2).map((post: any) => ({ ...post })),
  }),
}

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
    async posts_page(_parent, _args, context, info) {
      return await graph.resolvePage(db.post, r.cursor({ fields: ["text"], take: 2 }), {
        context,
        info,
      })
    },
    async posts_page_by_author(_parent, _args, context, info) {
      return await graph.resolvePage(
        db.post,
        r.cursor({ fields: ["author.password", "text"], take: 2 }),
        { context, info },
      )
    },
    async posts_custom_page(_parent, { paginator, source }, context, info) {
      return await graph.resolvePage(
        postSources[source ?? "all"]!,
        { path: ["nodes"], paginate: customPaginators[paginator]! },
        { context, info },
      )
    },
    async posts_of_transformed_tables(_parent, _args, context, info) {
      return await graphOfTransformedTables.resolve(db.post.order("text"), { context, info })
    },
  },
}

const client = await createClient({ typeDefs: schema, resolvers })

/** Creates Alice and Bob with three posts each; the order by password is the opposite of the order by name. */
async function createUsersWithPosts() {
  const alice = await db.user.create({ name: "Alice", password: "secret 2" })
  const bob = await db.user.create({ name: "Bob", password: "secret 1" })
  await db.post.createMany(
    [1, 2, 3].flatMap(n => [
      { author_id: alice.id, text: `a${n}` },
      { author_id: bob.id, text: `b${n}` },
    ]),
  )
  return { alice, bob }
}

test("field transform", async () => {
  await db.user.create({ name: "Alice", password: "secret" })

  expect(
    await client.request(gql`
      {
        user(id: 1) {
          id
          name
          password
        }
      }
    `),
    "reject password to public",
  ).toEqual({
    user: { id: 1, name: "Alice", password: null },
  })

  expect(
    await client.request(
      gql`
        {
          user(id: 1) {
            id
            name
            password
          }
        }
      `,
      undefined,
      { user_id: "2" },
    ),
    "reject password to other users",
  ).toEqual({
    user: { id: 1, name: "Alice", password: null },
  })

  expect(
    await client.request(
      gql`
        {
          user(id: 1) {
            id
            name
            password
          }
        }
      `,
      undefined,
      { user_id: "1" },
    ),
    "return own password to user",
  ).toEqual({
    user: { id: 1, name: "Alice", password: "secret" },
  })
})

test("field transform through relations", async () => {
  await createUsersWithPosts()

  expect(
    await client.request(gql`
      {
        users {
          password
          posts {
            text
            author {
              password
              masked_name
              slow_name
            }
          }
        }
      }
    `),
  ).toEqual({
    users: ["Alice", "Bob"].map(name => ({
      password: null,
      posts: [1, 2, 3].map(n => ({
        text: `z-${name[0]!.toLowerCase()}${n}`,
        author: { password: null, masked_name: "***", slow_name: `slow ${name}` },
      })),
    })),
  })
})

test("field transform in a root page", async () => {
  await createUsersWithPosts()

  const query = gql`
    query ($cursor: String) {
      page: posts_page(cursor: $cursor) {
        nodes {
          text
          author {
            masked_name
          }
        }
        cursor
      }
    }
  `
  const author = { masked_name: "***" }
  const page1 = await client.request<any>(query)
  expect(page1.page.nodes).toEqual([
    { text: "z-a1", author },
    { text: "z-a2", author },
  ])
  const page2 = await client.request<any>(query, { cursor: page1.page.cursor })
  expect(page2.page.nodes).toEqual([
    { text: "z-a3", author },
    { text: "z-b1", author },
  ])
})

test("field transform of a relation that sorts the page", async () => {
  await createUsersWithPosts()

  const query = gql`
    query ($cursor: String) {
      page: posts_page_by_author(cursor: $cursor) {
        nodes {
          text
          author {
            password
          }
        }
        cursor
      }
    }
  `
  const author = { password: null }
  const page1 = await client.request<any>(query)
  expect(page1.page.nodes).toEqual([
    { text: "z-b1", author },
    { text: "z-b2", author },
  ])
  const page2 = await client.request<any>(query, { cursor: page1.page.cursor })
  expect(page2.page.nodes).toEqual([
    { text: "z-b3", author },
    { text: "z-a1", author },
  ])
})

test.each(Object.keys(customPaginators))(
  "field transform with a paginator that %s",
  async paginator => {
    await createUsersWithPosts()

    expect(
      await client.request(
        gql`
          query ($paginator: String!) {
            posts_custom_page(paginator: $paginator) {
              nodes {
                text
                author {
                  masked_name
                  posts {
                    text
                  }
                }
              }
            }
          }
        `,
        { paginator },
      ),
    ).toEqual({
      posts_custom_page: {
        nodes: ["z-a1", "z-a2"].map(text => ({
          text,
          author: {
            masked_name: "***",
            posts: [{ text: "z-a1" }, { text: "z-a2" }, { text: "z-a3" }],
          },
        })),
      },
    })
  },
)

test.each(Object.keys(customPaginators))(
  "field transform with a paginator that %s changed by a hook",
  async paginator => {
    await createUsersWithPosts()

    expect(
      await client.request(
        gql`
          query ($paginator: String!) {
            posts_custom_page(paginator: $paginator, source: "changed by a hook") {
              nodes {
                text
              }
            }
          }
        `,
        { paginator },
      ),
    ).toEqual({ posts_custom_page: { nodes: [{ text: "z-a2" }] } })
  },
)

test.each(Object.keys(customPaginators))(
  "field transform with a paginator that %s without results",
  async paginator => {
    await createUsersWithPosts()

    expect(
      await client.request(
        gql`
          query ($paginator: String!) {
            posts_custom_page(paginator: $paginator, source: "none") {
              nodes {
                text
              }
            }
          }
        `,
        { paginator },
      ),
    ).toEqual({ posts_custom_page: { nodes: [] } })
  },
)

test.each([
  ["before", "posts_page { nodes { text } cursor } summary"],
  ["after", "summary posts_page { nodes { text } cursor }"],
])("field transform reads a page selected %s it", async (_order, selection) => {
  const { alice, bob } = await createUsersWithPosts()

  const { users } = await client.request<any>(`{ users { ${selection} } }`)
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

  // Each user has a cursor of their own.
  for (const [index, { id }] of [alice, bob].entries()) {
    const { user } = await client.request<any>(
      gql`
        query ($id: Int!, $cursor: String) {
          user(id: $id) {
            posts_page(cursor: $cursor) {
              nodes {
                text
              }
            }
          }
        }
      `,
      { id, cursor: users[index].posts_page.cursor },
    )
    expect(user.posts_page.nodes).toEqual([{ text: index ? "z-b3" : "z-a3" }])
  }
})

test.each(["loaded_names name slow_name masked_name", "masked_name slow_name name loaded_names"])(
  "field transform reads the loaded values of other fields: %s",
  async selection => {
    await createUsersWithPosts()

    const user = {
      loaded_names: "Alice,Alice,Alice,Alice",
      name: "Alice",
      slow_name: "slow Alice",
      masked_name: "***",
    }
    const { users, posts } = await client.request<any>(
      `{ users { ${selection} } posts { author { ${selection} } } }`,
    )
    expect(users[0]).toEqual(user)
    expect(posts[0]).toEqual({ author: user })
  },
)

test("query transform of a custom field resolver reads the transformed value", async () => {
  await createUsersWithPosts()

  const { users, posts } = await client.request<any>(gql`
    {
      users {
        slow_name
        masked_name
        masked_name_copy
      }
      posts {
        author {
          slow_name
          masked_name
          masked_name_copy
        }
      }
    }
  `)
  const user = { slow_name: "slow Alice", masked_name: "***", masked_name_copy: "***" }
  expect(users[0]).toEqual(user)
  expect(posts[0]).toEqual({ author: user })
})

test.each([
  "{ users { failing } }",
  "{ posts { author { failing slow_name } } }",
  "{ posts_page { nodes { author { failing } } } }",
])("error in a field transform: %s", async query => {
  await createUsersWithPosts()

  await expect(client.request(query)).rejects.toThrow("Transform failed.")
})

test("table transform through relations", async () => {
  await createUsersWithPosts()

  const { posts } = await client.request<any>(gql`
    {
      posts: posts_of_transformed_tables {
        text
        author {
          name
        }
      }
    }
  `)
  expect(posts[0]).toEqual({ text: "table a1", author: { name: "table Alice" } })
})
