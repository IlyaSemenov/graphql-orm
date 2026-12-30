import { expect, test } from "bun:test"
import { setTimeout } from "node:timers/promises"

import type { GraphQLResolveInfo } from "graphql"
import { buildSchema, graphql } from "graphql"
import { Model, raw } from "objection"
import * as r from "objection-graphql-resolver"

import { Options, testRepeatedFields } from "../../../base/tests/repeated-fields"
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

  static get relationMappings() {
    return {
      author: {
        relation: Model.BelongsToOneRelation,
        modelClass: UserModel,
        join: { from: "post.author_id", to: "user.id" },
      },
    }
  }
}

const knex = await setupDb()
await knex.schema.createTable("user", table => {
  table.integer("id").primary()
  table.string("name").notNullable()
})
await knex.schema.createTable("post", table => {
  table.integer("id").primary()
  table.string("text").notNullable()
  table.integer("author_id").notNullable()
})
await knex("user").insert([
  { id: 1, name: "Alice" },
  { id: 2, name: "Bob" },
])
await knex("post").insert(
  ["a1", "b1", "a2", "b2", "a3", "b3"].map((text, index) => ({
    id: index + 1,
    text,
    author_id: text.startsWith("a") ? 1 : 2,
  })),
)

const graph = r.graph({
  User: r.model(UserModel, {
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
      upper_name: query => query.select(raw("upper(name) as upper_name")),
      posts_count: (query, { tree }) =>
        query.select(
          UserModel.relatedQuery("posts")
            .where("id", ">=", Number(tree.args.min_id))
            .count()
            .as("posts_count"),
        ),
      posts: r.relation({
        filters: true,
        modify: (query, { tree }) => query.orderBy("id", tree.args.newest_first ? "desc" : "asc"),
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
  Post: r.model(PostModel, {
    allowAllFields: true,
    fields: { author: r.relation({ filters: true }) },
  }),
})

testRepeatedFields({
  runsTransformsConcurrently: false,
  resolvers: {
    user: (id, info) => graph.resolve(UserModel.query().findById(id), { context: undefined, info }),
    users: info => graph.resolve(UserModel.query().orderBy("id"), { context: undefined, info }),
  },
})

test("transforms run one after another in the order of the selections", async () => {
  const schema = buildSchema(`
    type Query { user: User! }
    type User { name: String!, tagged_name(tag: String!): String! }
  `)
  const events: string[] = []
  const graph = r.graph({
    User: r.model(UserModel, {
      fields: {
        name: r.field({ transform: () => "***" }),
        tagged_name: r.field({
          tableField: "name",
          async transform(_name, user, { tree }) {
            const { tag } = tree.args
            events.push(`start ${tag}`)
            await setTimeout(1)
            events.push(`end ${tag}`)
            return `${user.name} ${tag}`
          },
        }),
      },
    }),
  })
  const { data } = await graphql({
    schema,
    source: `
      {
        user { a: tagged_name(tag: "a") name b: tagged_name(tag: "b") c: tagged_name(tag: "c") }
      }
    `,
    rootValue: {
      user: (_args: unknown, context: unknown, info: GraphQLResolveInfo) =>
        graph.resolve(UserModel.query().findById(1), { context, info }),
    },
  })
  expect(JSON.parse(JSON.stringify(data))).toEqual({
    user: { a: "Alice a", name: "***", b: "*** b", c: "*** c" },
  })
  expect(events).toEqual(["start a", "end a", "start b", "end b", "start c", "end c"])
})

test.each([
  ["a spread", (user: Model) => ({ ...user })],
  ["$clone", (user: Model) => user.$clone()],
])("transforms run on the copy of the object that a hook makes with %s", async (_name, copy) => {
  const schema = buildSchema(`
    type Query { user: User! }
    type User { name: String!, found_name(note: String): String!, posts(note: String): [Post!], id: Int! }
    type Post { id: Int! }
  `)
  const graph = r.graph({
    User: r.model(UserModel, {
      fields: {
        name: r.field({ transform: () => "***" }),
        found_name: r.field({ tableField: "name", transform: (_name, user) => user.name }),
        posts: r.relation({ transform: () => null }),
        // Replaces the object between the transforms.
        id: query => query.select("id").runAfter((user: any) => copy(user)),
      },
    }),
    Post: r.model(PostModel),
  })
  const { data, errors } = await graphql({
    schema,
    source: `
      {
        user {
          a: found_name(note: "a")
          posts1: posts(note: "a") { id }
          id
          name
          b: found_name(note: "b")
          posts2: posts(note: "b") { id }
        }
      }
    `,
    rootValue: {
      user: (_args: unknown, context: unknown, info: GraphQLResolveInfo) =>
        graph.resolve(UserModel.query().findById(1), { context, info }),
    },
  })
  expect(errors).toBeUndefined()
  expect(JSON.parse(JSON.stringify(data))).toEqual({
    user: { a: "Alice", posts1: null, id: 1, name: "***", b: "***", posts2: null },
  })
})
