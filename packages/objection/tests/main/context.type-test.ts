import { expectTypeOf, test } from "bun:test"

import { Model } from "objection"
import * as r from "objection-graphql-resolver"

class PostModel extends Model {
  static tableName = "post"

  declare id: number
}

interface Context {
  userId: number
}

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
