import * as r from "@kern-orm/graphql"
import { bindSchema, declareTable, defineSchema, many } from "kern-orm"
import * as t from "kern-orm/types"

import { testPageSize } from "../../../base/tests/page-size"
import { database, testTransaction, useTestFixture } from "../setup"

const user = declareTable("user", {
  id: t.integer.primaryKey(),
})

const post = declareTable("post", {
  id: t.integer.primaryKey(),
  authorId: t.integer.columnName("author_id"),
})

const schema = defineSchema({ user, post }).$relations({
  user: {
    posts: many(post, { from: "id", to: "authorId" }),
  },
})

const db = bindSchema(schema, database)

useTestFixture(async () => {
  await db.$script`
    create table "user" (id integer primary key);
    create table post (id integer primary key, author_id integer not null);
  `
  await db.user.insert({ id: 1 })
  await db.post.insertMany(
    Array.from({ length: 12 }, (_, index) => ({ id: index + 1, authorId: 1 })),
  )
})

testPageSize(options => {
  const paginator = r.cursor({ fields: ["id"], ...options })
  const graph = r.graph({
    User: r.table(db.user, { fields: { id: true, posts: r.page(paginator) } }),
    Post: r.table(db.post),
  })
  return {
    posts: info =>
      testTransaction(
        async () => await graph.resolvePage(db.post, paginator, { context: {}, info }),
      ),
    user: info =>
      testTransaction(async () => await graph.resolve(db.user.find(1), { context: {}, info })),
  }
})
