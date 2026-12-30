import { expect, test } from "bun:test"

import type { GraphQLResolveInfo } from "graphql"
import { buildSchema, graphql } from "graphql"
import * as r from "orchid-graphql"

import { testFilterKeys } from "../../../base/tests/filter-keys"
import { BaseTable, createDb } from "../setup"

class UserTable extends BaseTable {
  readonly table = "user"

  columns = this.setColumns(t => ({
    id: t.integer().primaryKey(),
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
    id: t.integer().primaryKey(),
    title: t.text(),
    text: t.text(),
    operator_id: t.integer(),
    author_id: t.integer(),
  }))
}

const db = await createDb({ user: UserTable, post: PostTable })

await db.$query`
  create table "user" (id integer primary key);
  create table post (
    id integer primary key,
    title text not null,
    text text not null,
    operator_id integer not null,
    author_id integer not null
  );
`
await db.user.create({ id: 1 })
await db.post.createMany([
  { id: 1, title: "a", text: "b", operator_id: 10, author_id: 1 },
  { id: 2, title: "b", text: "a", operator_id: 20, author_id: 1 },
])

const paginator = r.cursor({ fields: ["id"] })

testFilterKeys({
  field: r.field,
  createResolvers(postOptions, graphOptions) {
    const graph = r.graph(
      {
        User: r.table(db.user, {
          allowAllFields: false,
          fields: {
            id: true,
            posts: r.relation({ filters: true }),
            posts_page: r.page(paginator, { tableField: "posts", filters: true }),
          },
        }),
        Post: r.table(db.post, postOptions),
      },
      graphOptions,
    )
    const options = { context: undefined, filters: true }
    return {
      posts: async info => await graph.resolve(db.post.order("id"), { ...options, info }),
      posts_page: async info => await graph.resolvePage(db.post, paginator, { ...options, info }),
      user: async info => await graph.resolve(db.user.find(1), { ...options, info }),
      users: async info => await graph.resolve(db.user, { ...options, info }),
    }
  },
})

test("a restricted filter accepts the GraphQL name of a table-qualified column", async () => {
  const graph = r.graph({
    Post: r.table(db.post, {
      restrictFilters: true,
      fields: { id: true, heading: "post.title" },
    }),
  })
  const { data, errors } = await graphql({
    schema: buildSchema(`
      scalar Filter
      type Post { id: Int!, heading: String! }
      type Query { posts(filter: Filter): [Post!]! }
    `),
    source: '{ posts(filter: { heading__startsWith: "b" }) { id heading } }',
    rootValue: {
      posts: async (_args: unknown, context: unknown, info: GraphQLResolveInfo) =>
        await graph.resolve(db.post, { context, info, filters: true }),
    },
  })
  expect(errors).toBeUndefined()
  expect(JSON.parse(JSON.stringify(data))).toEqual({ posts: [{ id: 2, heading: "b" }] })
})
