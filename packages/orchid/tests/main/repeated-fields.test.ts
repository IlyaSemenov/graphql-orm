import * as r from "orchid-graphql"

import { Options, testRepeatedFields } from "../../../base/tests/repeated-fields"
import { BaseTable, createDb } from "../setup"

class UserTable extends BaseTable {
  readonly table = "user"

  columns = this.setColumns(t => ({
    id: t.integer().primaryKey(),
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
    id: t.integer().primaryKey(),
    text: t.text(),
    author_id: t.integer(),
  }))

  relations = {
    author: this.belongsTo(() => UserTable, {
      // Filters of the relation can exclude the author.
      required: false,
      columns: ["author_id"],
      references: ["id"],
    }),
  }
}

const db = await createDb({ user: UserTable, post: PostTable })

await db.$query`
  create table "user" (id integer primary key, name text not null);
  create table post (id integer primary key, text text not null, author_id integer not null);
`
await db.user.createMany([
  { id: 1, name: "Alice" },
  { id: 2, name: "Bob" },
])
await db.post.createMany(
  ["a1", "b1", "a2", "b2", "a3", "b3"].map((text, index) => ({
    id: index + 1,
    text,
    author_id: text.startsWith("a") ? 1 : 2,
  })),
)

const graph = r.graph({
  User: r.table(db.user, {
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
      upper_name: query => query.select({ upper_name: query.sql<string>`upper(name)` }),
      posts_count: (query, { tree }) =>
        query.select({
          posts_count: (user: any) =>
            user.posts.where({ id: { gte: Number(tree.args.min_id) } }).count(),
        } as any),
      posts: r.relation({
        filters: true,
        modify: (query, { tree }) => query.order({ id: tree.args.newest_first ? "DESC" : "ASC" }),
      }),
      wrapped_posts: (query, context) =>
        r.relation({ tableField: "posts", filters: true })(query, context),
      labeled_posts: r.relation({
        tableField: "posts",
        modify: query => query.order("id"),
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
  Post: r.table(db.post, {
    allowAllFields: true,
    fields: { author: r.relation({ filters: true }) },
  }),
})

testRepeatedFields({
  runsTransformsConcurrently: true,
  resolvers: {
    user: async (id, info) =>
      await graph.resolve(db.user.findOptional(id), { context: undefined, info }),
    users: async info => await graph.resolve(db.user.order("id"), { context: undefined, info }),
  },
})
