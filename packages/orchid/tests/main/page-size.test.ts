import * as r from "orchid-graphql"

import { testPageSize } from "../../../base/tests/page-size"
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
    author_id: t.integer(),
  }))
}

const db = await createDb({ user: UserTable, post: PostTable })

await db.$query`
  create table "user" (id integer primary key);
  create table post (id integer primary key, author_id integer not null);
`
await db.user.create({ id: 1 })
await db.post.createMany(
  Array.from({ length: 12 }, (_, index) => ({ id: index + 1, author_id: 1 })),
)

testPageSize(options => {
  const paginator = r.cursor({ fields: ["id"], ...options })
  const graph = r.graph({
    User: r.table(db.user, { fields: { id: true, posts: r.page(paginator) } }),
    Post: r.table(db.post),
  })
  return {
    posts: async info => await graph.resolvePage(db.post, paginator, { context: undefined, info }),
    user: async info => await graph.resolve(db.user.find(1), { context: undefined, info }),
  }
})
