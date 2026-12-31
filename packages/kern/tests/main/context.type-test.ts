import { expectTypeOf, test } from "bun:test"

import * as r from "@kern-orm/graphql"

import { db } from "../setup"

interface Context {
  userId: number
}

const { defineTableResolver, createGraphResolver } = r.withContext<Context>()

test("a standalone table preserves context and query inference", () => {
  const Post = defineTableResolver(db.post, {
    modify(query, { context }) {
      expectTypeOf(query).toEqualTypeOf(db.post)
      expectTypeOf(context).toEqualTypeOf<Context>()
      return query.where({ authorId: context.userId })
    },
    transform(_post, { context }) {
      expectTypeOf(context).toEqualTypeOf<Context>()
    },
    modifiers: {
      mine(query, _value, { context }) {
        expectTypeOf(context).toEqualTypeOf<Context>()
        return query.where({ authorId: context.userId })
      },
    },
    fields: {
      id: true,
      body: "text",
      upper_text(query, { context }) {
        expectTypeOf(context).toEqualTypeOf<Context>()
        return query.select(post => ({ upper_text: post.text.upper() }))
      },
      preview: r.field({
        modify(query, { context }) {
          expectTypeOf(query).toEqualTypeOf(db.post)
          expectTypeOf(context).toEqualTypeOf<Context>()
          return query.select(post => ({ preview: post.text.left(100) }))
        },
        transform(preview, _post, { context }) {
          expectTypeOf(preview).toEqualTypeOf<string>()
          expectTypeOf(context).toEqualTypeOf<Context>()
          return preview.trim()
        },
      }),
      author: r.relation({
        modify(query, { context }) {
          expectTypeOf(query.table).toEqualTypeOf(db.user.table)
          expectTypeOf(context).toEqualTypeOf<Context>()
          return query.where({ id: context.userId })
        },
      }),
      tags: r.page(r.cursor({ fields: ["id"] }), {
        modify(query, { context }) {
          expectTypeOf(query.table).toEqualTypeOf(db.tag.table)
          expectTypeOf(context).toEqualTypeOf<Context>()
          return query.where({ name: "News" })
        },
      }),
    },
  })
  expectTypeOf(createGraphResolver({ Post, User: defineTableResolver(db.user) })).toEqualTypeOf<
    r.KernGraphResolver<Context>
  >()
})

test("bound and unbound functions work together", () => {
  createGraphResolver(
    { User: r.table(db.user), Post: defineTableResolver(db.post) },
    { allowAllFields: true },
  )
  expectTypeOf(r.graph({ Post: defineTableResolver(db.post) })).toEqualTypeOf<
    r.KernGraphResolver<Context>
  >()
})

test("a table rejects names that its query does not have", () => {
  // @ts-expect-error the table has no such column
  defineTableResolver(db.post, { fields: { body: "txet" } })
  defineTableResolver(db.post, {
    fields: {
      // @ts-expect-error the table has no such column
      a: r.field({ tableField: "txet" }),
      // @ts-expect-error the related table has no such column
      author: r.relation({ modify: query => query.where({ text: "a" }) }),
    },
  })
})
