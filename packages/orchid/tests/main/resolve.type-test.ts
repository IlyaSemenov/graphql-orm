import { expectTypeOf, test } from "bun:test"

import type { GraphQLResolveInfo } from "graphql"
import * as r from "orchid-graphql"
import { createBaseTable } from "orchid-orm"
import { orchidORM } from "orchid-orm/postgres-js"

const BaseTable = createBaseTable()

class PostTable extends BaseTable {
  readonly table = "post"

  columns = this.setColumns(t => ({
    id: t.serial().primaryKey(),
    text: t.text(),
  }))
}

const db = orchidORM(
  {},
  {
    post: PostTable,
  },
)

// Similar to db.post, but not necessary so.
interface Post {
  id: number
  text: number
  excerpt: string
  tags: string[]
}

interface Context {
  postId: number
}

const graph = r.graph<Context>({
  Post: r.table(db.post, {
    modify(query, { context }) {
      expectTypeOf(query).not.toBeAny()
      expectTypeOf(context).toEqualTypeOf<Context>()
      return query.where({ id: context.postId })
    },
    transform(_instance, { context, type }) {
      expectTypeOf(context).toEqualTypeOf<Context>()
      expectTypeOf(type).toEqualTypeOf<string>()
    },
  }),
})

declare const ctx: { info: GraphQLResolveInfo; context: Context }

test("valid query type", () => {
  expectTypeOf(graph.resolve(db.post, ctx)).toEqualTypeOf<Promise<unknown>>()
  expectTypeOf(graph.resolve<Post[]>(db.post.all(), ctx)).toEqualTypeOf<Promise<Post[]>>()
  expectTypeOf(graph.resolve<Post[]>(db.post.where({ text: "foo" }), ctx)).toEqualTypeOf<
    Promise<Post[]>
  >()
  expectTypeOf(graph.resolve<Post>(db.post.find(1), ctx)).toEqualTypeOf<Promise<Post>>()
  expectTypeOf(graph.resolve<Post | undefined>(db.post.findOptional(1), ctx)).toEqualTypeOf<
    Promise<Post | undefined>
  >()
})

test("an unselected path can return undefined", () => {
  expectTypeOf(graph.resolve<Post>(db.post.find(1), { ...ctx, path: ["post"] })).toEqualTypeOf<
    Promise<Post | undefined>
  >()
})

test("invalid query type", () => {
  // @ts-expect-error all() query should not be allowed for Post return type
  void graph.resolve<Post>(db.post.all(), ctx)
  // @ts-expect-error count() query should not be allowed for Post return type
  void graph.resolve<Post>(db.post.count(), ctx)
  // @ts-expect-error get() query should not be allowed for Post return type
  void graph.resolve<Post>(db.post.get("text"), ctx)
  // @ts-expect-error findOptional() query should not be allowed for Post return type
  void graph.resolve<Post>(db.post.findOptional(1), ctx)
  // @ts-expect-error find(1) query should not be allowed for Post[] return type
  void graph.resolve<Post[]>(db.post.find(1), ctx)
})

test("query type inference", () => {
  expectTypeOf(graph.resolve(db.post.find(1), ctx)).toEqualTypeOf<Promise<unknown>>()
  expectTypeOf(graph.resolve(db.post.findOptional(1), ctx)).toEqualTypeOf<Promise<unknown>>()
  void ((): Promise<Post> => graph.resolve(db.post.find(1), ctx))
  // @ts-expect-error find(1) query should not be allowed for Post[] return type
  void ((): Promise<Post[]> => graph.resolve(db.post.find(1), ctx))
})

test("only row queries can be resolved without an expected result type", () => {
  // @ts-expect-error count returns a number
  void graph.resolve(db.post.count(), ctx)
  // @ts-expect-error get returns a single column value
  void graph.resolve(db.post.get("text"), ctx)
  // @ts-expect-error pluck returns a list of column values
  void graph.resolve(db.post.pluck("text"), ctx)
})

test("resolvePage returns a transformed query", () => {
  const page = graph.resolvePage(db.post, r.cursor(), ctx)
  expectTypeOf(page).toMatchTypeOf<PromiseLike<unknown>>()
  // @ts-expect-error a transformed Orchid query cannot be filtered
  void page.where
})
