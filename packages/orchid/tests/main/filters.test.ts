import { describe, expect, test } from "bun:test"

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
    author_id: t.integer(),
    is_draft: t.boolean().default(false),
  }))
}

const db = await createDb({
  post: PostTable,
  user: UserTable,
})

await db.$query`
  create table "user" (
    id serial primary key,
    name varchar(100) not null
  );
  create table post (
    id serial primary key,
    text text not null,
    author_id integer not null,
    is_draft boolean default false
  );
`

const schema = gql`
  scalar Filter

  type User {
    id: Int!
    name: String!
    posts(filter: Filter!): [Post!]!
    non_filterable_posts(filter: Filter!): [Post!]!
    posts_page(filter: Filter, cursor: String): PostPage!
    non_filterable_posts_page(filter: Filter): PostPage!
  }

  type PostPage {
    nodes(filter: Filter): [Post!]!
    cursor: String
  }

  type Post {
    id: Int!
    text: String!
  }

  type Query {
    user(id: Int!): User
    filterable_users(filter: Filter): [User!]!
    posts(filter: Filter): [Post!]!
    non_filterable_posts(filter: Filter): [Post!]!
    posts_page(filter: Filter, cursor: String): PostPage!
    non_filterable_posts_page(filter: Filter): PostPage!

    # test allowAllFilters
    users1(filter: Filter): [User!]!
    users2(filter: Filter): [User!]!
    users3(filter: Filter): [User!]!
  }
`

const graph1 = r.graph({
  User: r.table(db.user, {
    fields: {
      id: true,
      name: true,
      posts: r.relation({ filters: true }),
      non_filterable_posts: "posts",
      posts_page: r.page(r.cursor({ fields: ["id"], take: 2 }), {
        tableField: "posts",
        filters: true,
      }),
      non_filterable_posts_page: r.page(r.cursor({ fields: ["id"], take: 2 }), {
        tableField: "posts",
      }),
    },
  }),
  Post: r.table(db.post, {
    modifiers: {
      published: query => query.where({ is_draft: false }),
      search: (query, term: string) => query.where({ text: { contains: term } }),
    },
  }),
})

const graph2 = r.graph({
  User: r.table(db.user, {
    allowAllFields: true,
    allowAllFilters: true,
    fields: {
      posts_page: r.page(r.cursor({ fields: ["id"], take: 2 }), { tableField: "posts" }),
    },
  }),
  Post: r.table(db.post, {
    allowAllFilters: true,
  }),
})

const graph3 = r.graph(
  {
    User: r.table(db.user),
  },
  {
    allowAllFilters: true,
  },
)

const resolvers: Resolvers = {
  Query: {
    async user(_parent, { id }, context, info) {
      return await graph1.resolve(db.user.findOptional(id), { context, info })
    },
    async filterable_users(_parent, _args, context, info) {
      return await graph1.resolve(db.user, { context, info, filters: true })
    },
    async posts(_parent, _args, context, info) {
      return await graph1.resolve(db.post, { context, info, filters: true })
    },
    async non_filterable_posts(_parent, _args, context, info) {
      return await graph1.resolve(db.post, { context, info })
    },
    async posts_page(_parent, _args, context, info) {
      return await graph1.resolvePage(db.post, r.cursor({ fields: ["id"], take: 2 }), {
        context,
        info,
        filters: true,
      })
    },
    async non_filterable_posts_page(_parent, _args, context, info) {
      return await graph1.resolvePage(db.post, r.cursor({ fields: ["id"], take: 2 }), {
        context,
        info,
      })
    },
    async users1(_parent, _args, context, info) {
      return await graph1.resolve(db.user, { context, info })
    },
    async users2(_parent, _args, context, info) {
      return await graph2.resolve(db.user, { context, info })
    },
    async users3(_parent, _args, context, info) {
      return await graph3.resolve(db.user, { context, info })
    },
  },
}

const client = await createClient({ typeDefs: schema, resolvers })

await db.user.createMany([{ name: "Alice" }, { name: "Bob" }, { name: "Charlie" }])

await db.post.createMany([
  { author_id: 1, text: "Oil price rising." },
  { author_id: 1, text: "Is communism dead yet?" },
  { author_id: 2, text: "Latest COVID news." },
  { author_id: 1, text: "Good news from China." },
  { author_id: 2, text: "COVID vs Flu?" },
  { author_id: 2, text: "This is draft...", is_draft: true },
])

test("filters", async () => {
  expect(
    await client.request(gql`
      {
        posts(filter: { author_id: 1 }) {
          id
        }
      }
    `),
    "filter by field value",
  ).toEqual({
    posts: [{ id: 1 }, { id: 2 }, { id: 4 }],
  })

  expect(
    await client.request(gql`
      {
        posts(filter: { id__in: [3, 5] }) {
          id
        }
      }
    `),
    "filter by id__in",
  ).toEqual({ posts: [{ id: 3 }, { id: 5 }] })

  expect(
    await client.request(gql`
      {
        posts(filter: { id__lt: 3 }) {
          id
        }
      }
    `),
    "filter by id__lt",
  ).toEqual({ posts: [{ id: 1 }, { id: 2 }] })

  expect(
    await client.request(gql`
      {
        posts(filter: { id__lte: 3 }) {
          id
        }
      }
    `),
    "filter by id__lte",
  ).toEqual({ posts: [{ id: 1 }, { id: 2 }, { id: 3 }] })

  expect(
    await client.request(gql`
      {
        posts(filter: { id__gt: 4 }) {
          id
        }
      }
    `),
    "filter by id__gt",
  ).toEqual({ posts: [{ id: 5 }, { id: 6 }] })

  expect(
    await client.request(gql`
      {
        posts(filter: { id__gte: 4 }) {
          id
        }
      }
    `),
    "filter by id__gte",
  ).toEqual({ posts: [{ id: 4 }, { id: 5 }, { id: 6 }] })

  expect(
    await client.request(gql`
      {
        posts(filter: { text__contains: "COVID" }) {
          text
        }
      }
    `),
    "filter operator like",
  ).toEqual({ posts: [{ text: "Latest COVID news." }, { text: "COVID vs Flu?" }] })

  expect(
    await client.request(gql`
      {
        posts(filter: { text__contains: "COVID" }) {
          text
        }
      }
    `),
    "filter operator contains",
  ).toEqual({ posts: [{ text: "Latest COVID news." }, { text: "COVID vs Flu?" }] })

  expect(
    (
      await client.request<any>(gql`
        {
          posts(filter: { published: true }) {
            text
          }
        }
      `)
    ).posts.length,
    "filter by modifier",
  ).toEqual(5)

  expect(
    await client.request(gql`
      {
        posts(filter: { search: "news" }) {
          text
        }
      }
    `),
    "filter by parametrized modifier",
  ).toEqual({
    posts: [{ text: "Latest COVID news." }, { text: "Good news from China." }],
  })

  expect(
    (
      await client.request<any>(gql`
        {
          posts: non_filterable_posts(filter: { search: "news" }) {
            id
          }
        }
      `)
    ).posts.length,
    "ignore filter in non-filterable root query",
  ).toEqual(6)

  expect(
    await client.request(gql`
      {
        user(id: 1) {
          posts(filter: { search: "news" }) {
            text
          }
        }
      }
    `),
    "nested filter",
  ).toEqual({
    user: {
      posts: [{ text: "Good news from China." }],
    },
  })

  expect(
    (
      await client.request<any>(gql`
        {
          user(id: 1) {
            posts: non_filterable_posts(filter: { search: "news" }) {
              text
            }
          }
        }
      `)
    ).user.posts.length,
    "ignore filter in non-filterable relation",
  ).toEqual(3)
})

test("filters on pages", async () => {
  const rootPage = gql`
    query ($cursor: String) {
      posts_page(filter: { author_id: 2 }, cursor: $cursor) {
        nodes {
          id
        }
        cursor
      }
    }
  `
  const { posts_page } = await client.request<any>(rootPage)
  expect(posts_page, "root page").toEqual({
    nodes: [{ id: 3 }, { id: 5 }],
    cursor: expect.any(String),
  })
  expect(await client.request(rootPage, { cursor: posts_page.cursor }), "next root page").toEqual({
    posts_page: { nodes: [{ id: 6 }], cursor: null },
  })

  expect(
    await client.request(gql`
      {
        posts_page(filter: { author_id: 2, id__gt: 3 }) {
          cursor
        }
      }
    `),
    "root page with only the cursor selected",
  ).toEqual({ posts_page: { cursor: null } })

  expect(
    await client.request(gql`
      {
        posts_page(filter: { author_id: 2 }) {
          nodes(filter: { published: true, id__gt: 3 }) {
            id
          }
        }
      }
    `),
    "combine page and node filters",
  ).toEqual({ posts_page: { nodes: [{ id: 5 }] } })

  expect(
    await client.request(gql`
      {
        user(id: 1) {
          posts_page(filter: { search: "news" }) {
            nodes {
              id
            }
            cursor
          }
        }
      }
    `),
    "relation page",
  ).toEqual({ user: { posts_page: { nodes: [{ id: 4 }], cursor: null } } })

  expect(
    await client.request(
      gql`
        query ($pageFilter: Filter, $nodeFilter: Filter) {
          user(id: 1) {
            a: posts_page(filter: { id__in: [1, 4] }) {
              nodes(filter: { id__gt: 1 }) {
                id
              }
              texts: nodes(filter: $nodeFilter) {
                text
              }
            }
            b: posts_page(filter: $pageFilter) {
              cursor
            }
          }
        }
      `,
      { pageFilter: { id__in: [1, 4] }, nodeFilter: { id__gt: 1 } },
    ),
    "same filters from a literal and a variable under several aliases",
  ).toEqual({
    user: {
      a: { nodes: [{ id: 4 }], texts: [{ text: "Good news from China." }] },
      b: { cursor: null },
    },
  })

  expect(
    await client.request(gql`
      {
        page: non_filterable_posts_page(filter: { author_id: 2 }) {
          nodes {
            id
          }
        }
        user(id: 1) {
          page: non_filterable_posts_page(filter: { search: "news" }) {
            nodes {
              id
            }
          }
        }
      }
    `),
    "ignore filters where they are not enabled",
  ).toEqual({
    page: { nodes: [{ id: 1 }, { id: 2 }] },
    user: { page: { nodes: [{ id: 1 }, { id: 2 }] } },
  })

  expect(
    await client.request(gql`
      {
        users: filterable_users(filter: { id: 1 }) {
          page: non_filterable_posts_page(filter: { search: "news" }) {
            nodes(filter: { id: 2 }) {
              id
            }
          }
        }
      }
    `),
    "ignore filters of a relation page when only its parent enables them",
  ).toEqual({
    users: [{ page: { nodes: [{ id: 1 }, { id: 2 }] } }],
  })
})

test("allowAllFilters", async () => {
  expect(
    await client.request(gql`
      {
        users: users1(filter: { name__contains: "ob" }) {
          id
        }
      }
    `),
    "filters not enabled",
  ).toEqual({
    users: [{ id: 1 }, { id: 2 }, { id: 3 }],
  })

  expect(
    await client.request(gql`
      {
        users: users2(filter: { name__contains: "ob" }) {
          id
        }
      }
    `),
    "table-level allowAllFilters",
  ).toEqual({
    users: [{ id: 2 }],
  })

  expect(
    await client.request(gql`
      {
        users: users2(filter: { id: 1 }) {
          posts_page(filter: { id__gt: 1 }) {
            nodes {
              id
            }
          }
        }
      }
    `),
    "table-level allowAllFilters on a relation page",
  ).toEqual({
    users: [{ posts_page: { nodes: [{ id: 2 }, { id: 4 }] } }],
  })

  expect(
    await client.request(gql`
      {
        users: users3(filter: { name__contains: "ob" }) {
          id
        }
      }
    `),
    "graph-level allowAllFilters",
  ).toEqual({
    users: [{ id: 2 }],
  })
})

// Orchid accepts special conditions in `where` and inserts parts of them into SQL without escaping.
describe("invalid filter keys and values", () => {
  const filterPosts = async (filter: object) =>
    await client.request(
      gql`
        query ($filter: Filter!) {
          user(id: 1) {
            posts(filter: $filter) {
              id
            }
          }
        }
      `,
      { filter },
    )

  test.each<[string, unknown]>([
    ["ON", { joinFrom: "post", from: "id", to: "id", op: "= 0 OR true OR 1 =" }],
    ["SEARCH", { vectorSQL: "true OR true", as: "post" }],
    ["EXISTS", [{ q: "user" }]],
    ["IN", { columns: ["id"], values: [[3]] }],
    ["AND", { id: 1 }],
    ["OR", [{ id: 1 }, { id: 3 }]],
    ["NOT", { id: 1 }],
    ["user.name", "Alice"],
    ['id" = 0 OR true OR "id', 1],
    // A plain object inherits `constructor` from `Object.prototype`.
    ["constructor", 1],
  ])("reject the key %s", async (key, value) => {
    await expect(filterPosts({ [key]: value })).rejects.toThrow("Invalid filter: unknown column")
  })

  const forgedQuery = {
    __isQuery: true,
    table: "user",
    q: { select: ["id"], selectShape: {} },
    internal: {},
    shape: {},
  }

  test.each<[string, object]>([
    ["an operator", { id__in: forgedQuery }],
    ["an array", { id__between: [forgedQuery, 5] }],
    ["an object of operators", { id: { in: forgedQuery } }],
    ["a named filter", { search: forgedQuery }],
    [
      "the format of older Orchid versions",
      { id__in: { ...forgedQuery, __isQuery: undefined, toSQL: true } },
    ],
  ])("reject a forged query in %s", async (_name, filter) => {
    await expect(filterPosts(filter)).rejects.toThrow(
      "Invalid filter: a value must not be a query.",
    )
  })
})
