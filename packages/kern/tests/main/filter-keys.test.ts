import * as r from "@kern-orm/graphql"
import { bindSchema, declareTable, defineSchema, many } from "kern-orm"
import * as t from "kern-orm/types"

import { testFilterKeys } from "../../../base/tests/filter-keys"
import { database, testTransaction, useTestFixture } from "../setup"

const user = declareTable("user", {
  id: t.integer.primaryKey(),
})

const post = declareTable("post", {
  id: t.integer.primaryKey(),
  title: t.text,
  text: t.text,
  operator_id: t.integer,
  author_id: t.integer,
})

const schema = defineSchema({ user, post }).$relations({
  user: {
    posts: many(post, { from: "id", to: "author_id" }),
  },
})

const db = bindSchema(schema, database)

useTestFixture(async () => {
  await db.$script`
    create table "user" (id integer primary key);
    create table post (
      id integer primary key,
      title text not null,
      text text not null,
      operator_id integer not null,
      author_id integer not null
    );
  `
  await db.user.insert({ id: 1 })
  await db.post.insertMany([
    { id: 1, title: "a", text: "b", operator_id: 10, author_id: 1 },
    { id: 2, title: "b", text: "a", operator_id: 20, author_id: 1 },
  ])
})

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
    const options = { context: {}, filters: true }
    return {
      posts: info =>
        testTransaction(
          async () => await graph.resolve(db.post.orderBy("id"), { ...options, info }),
        ),
      posts_page: info =>
        testTransaction(
          async () => await graph.resolvePage(db.post, paginator, { ...options, info }),
        ),
      user: info =>
        testTransaction(async () => await graph.resolve(db.user.find(1), { ...options, info })),
      users: info =>
        testTransaction(async () => await graph.resolve(db.user, { ...options, info })),
    }
  },
})
