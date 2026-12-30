import { expectTypeOf, test } from "bun:test"

import * as r from "@kern-orm/graphql"

import { db } from "../setup"

interface Context {
  userId: number
}

declare const enabled: boolean

test("callbacks receive a query of the table and the context of the graph", () => {
  r.graph<Context>({
    Post: r.table(db.post, {
      modify(query, { context }) {
        expectTypeOf(query).toEqualTypeOf(db.post)
        expectTypeOf(context).toEqualTypeOf<Context>()
        return query.where({ authorId: context.userId })
      },
      transform(_post, { context, type }) {
        expectTypeOf(context).toEqualTypeOf<Context>()
        expectTypeOf(type).toEqualTypeOf<string>()
      },
      fields: {
        upper_text: (query, { context }) => {
          expectTypeOf(context).toEqualTypeOf<Context>()
          return query.select(post => ({ upper_text: post.text.upper() }))
        },
        text: r.field({
          transform: (_text, _post, { context }) => expectTypeOf(context).toEqualTypeOf<Context>(),
        }),
        author: r.relation({
          modify: (query, { context }) => {
            expectTypeOf(context).toEqualTypeOf<Context>()
            return query.where(user => user.id.ne(context.userId)).where({ name: "Alice" })
          },
        }),
        tags: r.page(r.cursor({ fields: ["id"] }), {
          modify(query, { context, tree }) {
            expectTypeOf(context).toEqualTypeOf<Context>()
            return query.where({ name: tree.args.name as string })
          },
          transform(page, _post, { context }) {
            expectTypeOf(context).toEqualTypeOf<Context>()
            return page
          },
        }),
      },
      modifiers: {
        mine(query, _value, { context }) {
          expectTypeOf(context).toEqualTypeOf<Context>()
          return query.where({ authorId: context.userId })
        },
        // @ts-expect-error the table has no such column
        invalid: query => query.where({ author_id: 1 }),
      },
    }),
  })
})

test("a custom paginator gives its context type to callbacks and can call the cursor paginator", () => {
  const paginator: r.Paginator<r.KernOrmTypes, Context> = {
    path: ["nodes"],
    paginate(query, { graph, tree, schema, context }) {
      expectTypeOf(context).toEqualTypeOf<Context>()
      return r.cursor().paginate(query, { graph, tree, schema, context })
    },
  }
  r.page(paginator, {
    modify(query, { context }) {
      expectTypeOf(context).toEqualTypeOf<Context>()
      return query.where({ authorId: context.userId })
    },
  })
})

test("fields name columns and relations of the table", () => {
  r.table(db.post, {
    fields: {
      id: true,
      body: "text",
      writer: "author",
      other: enabled ? "text" : "id",
    },
  })
  // @ts-expect-error the table has no such column
  r.table(db.post, { fields: { body: "txet" } })
  // @ts-expect-error the table has no such relation
  r.table(db.post, { fields: { writer: "posts" } })
  // @ts-expect-error a field needs a resolver
  r.table(db.post, { fields: { body: undefined } })
})

test("extraFilterColumns accepts only column names", () => {
  r.table(db.post, { fields: { id: true }, extraFilterColumns: ["authorId"] })
  // @ts-expect-error the table has no such column
  r.table(db.post, { extraFilterColumns: ["author_id"] })
  // @ts-expect-error a relation is not a column
  r.table(db.post, { extraFilterColumns: ["author"] })
  r.table<Context>(db.post, { extraFilterColumns: ["authorId"] })
})

test("an explicit context types the callbacks, and the fields take any names", () => {
  r.table<Context>(db.post, {
    fields: {
      body: "text",
      computed(query, { context }) {
        expectTypeOf(context).toEqualTypeOf<Context>()
        return query
      },
    },
  })
})
