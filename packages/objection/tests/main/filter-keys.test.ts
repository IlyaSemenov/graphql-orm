import { expect, test } from "bun:test"

import type { GraphQLResolveInfo } from "graphql"
import { buildSchema, graphql } from "graphql"
import { Model } from "objection"
import * as r from "objection-graphql-resolver"

import { testFilterKeys } from "../../../base/tests/filter-keys"
import { setupDb } from "../setup/db"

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
}

class PostModel extends Model {
  static tableName = "post"

  static modifiers = {
    withTitle: (query: any, title: string) => query.where({ title }),
  }

  declare id: number

  get url() {
    return `/posts/${this.id}`
  }
}

const knex = await setupDb()
await knex.schema.createTable("user", table => {
  table.integer("id").primary()
})
await knex.schema.createTable("post", table => {
  table.integer("id").primary()
  table.string("title").notNullable()
  table.string("text").notNullable()
  table.integer("operator_id").notNullable()
  table.integer("author_id").notNullable()
})
await knex("user").insert({ id: 1 })
await knex("post").insert([
  { id: 1, title: "a", text: "b", operator_id: 10, author_id: 1 },
  { id: 2, title: "b", text: "a", operator_id: 20, author_id: 1 },
])

const paginator = r.cursor({ fields: ["id"] })

testFilterKeys({
  field: r.field,
  createResolvers(postOptions, graphOptions) {
    const graph = r.graph(
      {
        User: r.model(UserModel, {
          allowAllFields: false,
          fields: {
            id: true,
            posts: r.relation({ filters: true }),
            posts_page: r.page(paginator, { tableField: "posts", filters: true }),
          },
        }),
        Post: r.model(PostModel, postOptions),
      },
      graphOptions,
    )
    const options = { context: undefined, filters: true }
    return {
      posts: info => graph.resolve(PostModel.query().orderBy("id"), { ...options, info }),
      posts_page: info => graph.resolvePage(PostModel.query(), paginator, { ...options, info }),
      user: info => graph.resolve(UserModel.query().findById(1), { ...options, info }),
      users: info => graph.resolve(UserModel.query(), { ...options, info }),
    }
  },
})

test("a restricted filter accepts the modifiers of the model but not its getters", async () => {
  const graph = r.graph({
    Post: r.model(PostModel, { restrictFilters: true, fields: { id: true, url: true } }),
  })
  const getPosts = (filter: string) =>
    graphql({
      schema: buildSchema(`
        scalar Filter
        type Post { id: Int!, url: String! }
        type Query { posts(filter: Filter): [Post!]! }
      `),
      source: `{ posts(filter: ${filter}) { id url } }`,
      rootValue: {
        posts: (_args: unknown, context: unknown, info: GraphQLResolveInfo) =>
          graph.resolve(PostModel.query(), { context, info, filters: true }),
      },
    })
  const { data } = await getPosts('{ withTitle: "b" }')
  expect(JSON.parse(JSON.stringify(data))).toEqual({ posts: [{ id: 2, url: "/posts/2" }] })
  const { errors } = await getPosts('{ url: "/posts/2" }')
  expect(errors?.[0]?.message).toBe('Invalid filter: unknown key "url" for type Post.')
})

test.each<[string, r.FilterValue, r.FilterValue]>([
  ["a value", { number: 2 }, { operator_id: 20 }],
  ["an operator", { number__in: [2] }, { operator_id__gt: 10 }],
])(
  "a restricted filter by %s uses the columns of the type when the query joins a table",
  async (_name, ...filters) => {
    const graph = r.graph({
      Post: r.model(PostModel, {
        restrictFilters: true,
        fields: { number: "post.id" },
        extraFilterColumns: ["operator_id"],
      }),
    })
    for (const filter of filters) {
      const { data, errors } = await graphql({
        schema: buildSchema(`
        scalar Filter
        type Post { number: Int! }
        type Query { posts(filter: Filter): [Post!]! }
      `),
        source: "query ($filter: Filter) { posts(filter: $filter) { number } }",
        variableValues: { filter },
        rootValue: {
          posts: (_args: unknown, context: unknown, info: GraphQLResolveInfo) =>
            graph.resolve(PostModel.query().alias("p").join("post as next", "next.id", "p.id"), {
              context,
              info,
              filters: true,
            }),
        },
      })
      expect(errors).toBeUndefined()
      expect(JSON.parse(JSON.stringify(data))).toEqual({ posts: [{ number: 2 }] })
    }
  },
)

test("a filter accepts the columns of a joined table unless restrictFilters and fields limit its keys", async () => {
  const getUsers = (options: Parameters<typeof r.model>[1]) =>
    graphql({
      schema: buildSchema(`
        scalar Filter
        type User { id: Int! }
        type Query { users(filter: Filter): [User!]! }
      `),
      source: "{ users(filter: { operator_id: 20 }) { id } }",
      rootValue: {
        users: (_args: unknown, context: unknown, info: GraphQLResolveInfo) =>
          r
            .graph({ User: r.model(UserModel, options) })
            .resolve(UserModel.query().joinRelated("posts"), { context, info, filters: true }),
      },
    })
  for (const options of [
    { fields: { id: true } },
    { restrictFilters: true },
    { restrictFilters: true, fields: { id: true }, allowAllFields: true },
  ] as const) {
    const { data } = await getUsers(options)
    expect(JSON.parse(JSON.stringify(data))).toEqual({ users: [{ id: 1 }] })
  }
  const { errors } = await getUsers({ restrictFilters: true, fields: { id: true } })
  expect(errors?.[0]?.message).toBe('Invalid filter: unknown key "operator_id" for type User.')
})
