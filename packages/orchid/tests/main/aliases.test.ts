import { expect, mock, test } from "bun:test"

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
    name varchar(100) not null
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
    loud_name: String!
    posts: [Post!]!
    posts_page(cursor: String, take: Int): PostPage!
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

/** Receives the names of the fields selected for an author. */
const onAuthorSelection = mock((_fields: string[]) => {})

const graph = r.graph({
  User: r.table(db.user, {
    modify(query, { tree }) {
      if (tree.name === "author") {
        onAuthorSelection(Object.values(tree.fieldsByTypeName.User!).map(field => field.name))
      }
      return query
    },
    fields: {
      id: true,
      name: true,
      loud_name: r.field({ tableField: "name", transform: name => `${name}!` }),
      posts: r.relation({ modify: query => query.order("id") }),
      posts_page: r.page(r.cursor({ fields: ["id"], take: 2 }), { tableField: "posts" }),
    },
  }),
  Post: r.table(db.post),
})

const resolvers: Resolvers = {
  Query: {
    async user(_parent, { id }, context, info) {
      return await graph.resolve(db.user.findOptional(id), { context, info })
    },
  },
}

const client = await createClient({ typeDefs: schema, resolvers })

await db.user.create({ name: "Alice" })
await db.post.createMany([
  { author_id: 1, text: "Oil price rising." },
  { author_id: 1, text: "Good news from China." },
  { author_id: 1, text: "COVID vs Flu?" },
])

test("field under several aliases", async () => {
  expect(
    await client.request(gql`
      {
        user(id: 1) {
          name
          title: name
          loud_name
          loud_title: loud_name
        }
      }
    `),
  ).toEqual({
    user: { name: "Alice", title: "Alice", loud_name: "Alice!", loud_title: "Alice!" },
  })
})

test("relation under several aliases with different selections", async () => {
  expect(
    await client.request(gql`
      {
        user(id: 1) {
          posts {
            value: id
            author {
              id
            }
          }
          articles: posts {
            value: text
            writer: author {
              name
            }
          }
        }
      }
    `),
  ).toEqual({
    user: {
      posts: [
        { value: 1, author: { id: 1 } },
        { value: 2, author: { id: 1 } },
        { value: 3, author: { id: 1 } },
      ],
      articles: [
        { value: "Oil price rising.", writer: { name: "Alice" } },
        { value: "Good news from China.", writer: { name: "Alice" } },
        { value: "COVID vs Flu?", writer: { name: "Alice" } },
      ],
    },
  })
})

test("one response name for different fields at several levels of aliases", async () => {
  onAuthorSelection.mockClear()
  const { user } = await client.request<any>(gql`
    {
      user(id: 1) {
        a: posts {
          p: author {
            v: name
          }
          q: author {
            v: id
          }
        }
        b: posts {
          q: author {
            v: name
          }
        }
      }
    }
  `)
  expect(user.a[0]).toEqual({ p: { v: "Alice" }, q: { v: 1 } })
  expect(user.b[0]).toEqual({ q: { v: "Alice" } })
  expect(onAuthorSelection).toHaveBeenLastCalledWith(["name", "id"])
})

test("relation page under several aliases with different selections", async () => {
  expect(
    await client.request(gql`
      {
        user(id: 1) {
          posts_page {
            nodes {
              id
            }
          }
          articles: posts_page {
            items: nodes {
              text
            }
            cursor
          }
        }
      }
    `),
  ).toEqual({
    user: {
      posts_page: { nodes: [{ id: 1 }, { id: 2 }] },
      articles: {
        items: [{ text: "Oil price rising." }, { text: "Good news from China." }],
        cursor: expect.any(String),
      },
    },
  })
})
