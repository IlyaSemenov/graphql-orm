import { expectTypeOf, test } from "bun:test"

import type { GraphQLResolveInfo } from "graphql"
import { Model } from "objection"
import * as r from "objection-graphql-resolver"

class PostModel extends Model {
  static tableName = "post"

  declare id: number
}

interface Context {
  userId: number
}

interface AdminContext extends Context {
  isAdmin: boolean
}

declare const info: GraphQLResolveInfo

const { defineModelResolver, createGraphResolver } = r.withContext<Context>()

test("a standalone model preserves the context", () => {
  const Post = defineModelResolver(PostModel, {
    modify(query, { context }) {
      expectTypeOf(query).not.toBeAny()
      expectTypeOf(context).toEqualTypeOf<Context>()
      return query.where("id", context.userId)
    },
    transform(_post, { context }) {
      expectTypeOf(context).toEqualTypeOf<Context>()
    },
    modifiers: {
      visible(query, _value, { context }) {
        expectTypeOf(context).toEqualTypeOf<Context>()
        return query
      },
    },
    fields: {
      id: true,
      body: "text",
      computed(query, { context }) {
        expectTypeOf(context).toEqualTypeOf<Context>()
        return query
      },
      text: r.field({
        transform: (_text, _post, { context }) => expectTypeOf(context).toEqualTypeOf<Context>(),
      }),
      author: r.relation({
        modify(query, { context }) {
          expectTypeOf(context).toEqualTypeOf<Context>()
          return query
        },
      }),
      comments: r.page(r.cursor(), {
        modify(query, { context }) {
          expectTypeOf(context).toEqualTypeOf<Context>()
          return query
        },
      }),
    },
  })
  expectTypeOf(createGraphResolver({ Post })).toEqualTypeOf<r.ObjectionGraphResolver<Context>>()
})

test("bound and unbound functions work together", () => {
  createGraphResolver(
    { Post: defineModelResolver(PostModel), Reply: r.model(PostModel) },
    { allowAllFields: true },
  )
  expectTypeOf(r.graph({ Post: defineModelResolver(PostModel) })).toEqualTypeOf<
    r.ObjectionGraphResolver<Context>
  >()
})

test("a graph infers the context that satisfies all its models", () => {
  const Any = r.model(PostModel)
  const User = defineModelResolver(PostModel)
  const Admin = r.withContext<AdminContext>().defineModelResolver(PostModel)
  expectTypeOf(r.graph({ Any, User })).toEqualTypeOf<r.ObjectionGraphResolver<Context>>()
  expectTypeOf(r.graph({ User, Any })).toEqualTypeOf<r.ObjectionGraphResolver<Context>>()
  expectTypeOf(r.graph({ User, Admin })).toEqualTypeOf<r.ObjectionGraphResolver<AdminContext>>()
  expectTypeOf(r.graph({ Admin, User })).toEqualTypeOf<r.ObjectionGraphResolver<AdminContext>>()
})

test("a graph accepts models of different contexts with a type that satisfies both", () => {
  const Tenant = r.withContext<{ tenant: string }>().defineModelResolver(PostModel)
  r.graph<Context & { tenant: string }>({ User: defineModelResolver(PostModel), Tenant })
})

test("the graph in a callback takes only its context", () => {
  defineModelResolver(PostModel, {
    modify(query, { graph, context }) {
      void graph.resolve(PostModel.query(), { context, info })
      // @ts-expect-error the graph needs userId
      void graph.resolve(PostModel.query(), { context: { tenant: "a" }, info })
      return query
    },
  })
})

test("a graph rejects a model that needs another context", () => {
  // @ts-expect-error the context has no tenant
  createGraphResolver({ Post: r.withContext<{ tenant: string }>().defineModelResolver(PostModel) })
  // @ts-expect-error the context has no tenant
  r.graph<Context>({ Post: r.model<{ tenant: string }>(PostModel) })
})
