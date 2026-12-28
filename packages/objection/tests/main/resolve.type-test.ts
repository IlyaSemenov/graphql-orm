import { expectTypeOf, test } from "bun:test"

import type { GraphQLResolveInfo } from "graphql"
import type { Transaction } from "objection"
import { Model } from "objection"
import * as r from "objection-graphql-resolver"

class PostModel extends Model {
  static tableName = "post"

  declare id: number
}

interface Context {
  postId: number
}

const graph = r.graph<Context>({
  Post: r.model(PostModel, {
    modify(query, { context }) {
      expectTypeOf(query).not.toBeAny()
      expectTypeOf(context).toEqualTypeOf<Context>()
      return query.where("id", context.postId)
    },
    transform(_instance, { context, type }) {
      expectTypeOf(context).toEqualTypeOf<Context>()
      expectTypeOf(type).toEqualTypeOf<string>()
    },
  }),
})

declare const ctx: { info: GraphQLResolveInfo; context: Context }

test("callbacks of paginated relations have the context type of the graph", () => {
  const sharedPaginator = r.cursor()
  r.graph<Context>({
    Post: r.model(PostModel, {
      fields: {
        comments: r.page(r.cursor(), {
          modify(query, { context }) {
            expectTypeOf(context).toEqualTypeOf<Context>()
            return query.where("id", context.postId)
          },
          transform(page, _post, { context }) {
            expectTypeOf(context).toEqualTypeOf<Context>()
            return page
          },
        }),
        replies: r.page(sharedPaginator, {
          modify(query, { context }) {
            expectTypeOf(context).toEqualTypeOf<Context>()
            return query
          },
        }),
      },
    }),
  })
})

test("a custom paginator gives its context type to callbacks and can call the cursor paginator", () => {
  const paginator: r.Paginator<r.OrmTypes, Context> = {
    path: ["nodes"],
    paginate(query, { graph, tree, schema, context }) {
      expectTypeOf(context).toEqualTypeOf<Context>()
      return r.cursor().paginate(query, { graph, tree, schema, context })
    },
  }
  r.page(paginator, {
    modify(query, { context }) {
      expectTypeOf(context).toEqualTypeOf<Context>()
      return query.where("id", context.postId)
    },
  })
})

test("resolve preserves the query result type", () => {
  expectTypeOf(graph.resolve(PostModel.query(), ctx)).toEqualTypeOf<Promise<PostModel[]>>()
  expectTypeOf(graph.resolve(PostModel.query().findById(1), ctx)).toEqualTypeOf<
    Promise<PostModel | undefined>
  >()
})

test("resolvePage returns a query builder", () => {
  const page = graph.resolvePage(PostModel.query(), r.cursor(), ctx)
  expectTypeOf(page.transacting).toBeCallableWith({} as Transaction)
})

test("an unselected path can return undefined", () => {
  expectTypeOf(graph.resolve(PostModel.query(), { ...ctx, path: ["posts"] })).toEqualTypeOf<
    Promise<PostModel[] | undefined>
  >()
})
