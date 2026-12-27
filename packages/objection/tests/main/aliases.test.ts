import { beforeAll, expect, mock, test } from "bun:test"

import gql from "graphql-tag"
import { Model } from "objection"
import * as r from "objection-graphql-resolver"

import type { Resolvers } from "../setup"
import { setup } from "../setup"

class UserModel extends Model {
  static tableName = "user"

  static get relationMappings() {
    return {
      posts: {
        relation: Model.HasManyRelation,
        modelClass: PostModel,
        join: { from: "user.id", to: "post.author_id" },
      },
    }
  }

  declare id?: number
  declare name?: string
  declare posts?: PostModel[]
}

class PostModel extends Model {
  static tableName = "post"

  static get relationMappings() {
    return {
      author: {
        relation: Model.BelongsToOneRelation,
        modelClass: UserModel,
        join: { from: "post.author_id", to: "user.id" },
      },
    }
  }

  declare id?: number
  declare text?: string
  declare author_id?: number
  declare author?: UserModel
}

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
  User: r.model(UserModel, {
    modify(query, { tree }) {
      if (tree.name === "author") {
        onAuthorSelection(Object.values(tree.fieldsByTypeName.User!).map(field => field.name))
      }
      return query
    },
    fields: {
      id: true,
      name: true,
      loud_name: r.field({ modelField: "name", transform: name => `${name}!` }),
      posts: r.relation({ modify: query => query.orderBy("id") }),
      posts_page: r.page(r.cursor({ fields: ["id"], take: 2 }), { modelField: "posts" }),
    },
  }),
  Post: r.model(PostModel),
})

const resolvers: Resolvers = {
  Query: {
    user(_parent, { id }, context, info) {
      return graph.resolve(UserModel.query().findById(id), { context, info })
    },
  },
}

const { client, knex } = await setup({ typeDefs: schema, resolvers })

await knex.schema.createTable("user", user => {
  user.increments("id").notNullable().primary()
  user.string("name").notNullable()
})
await knex.schema.createTable("post", post => {
  post.increments("id").notNullable().primary()
  post.string("text").notNullable()
  post.integer("author_id").notNullable().references("user.id")
})

beforeAll(async () => {
  await UserModel.query().insert({ name: "Alice" })
  await PostModel.query().insertGraph([
    { author_id: 1, text: "Oil price rising." },
    { author_id: 1, text: "Good news from China." },
    { author_id: 1, text: "COVID vs Flu?" },
  ])
})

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
