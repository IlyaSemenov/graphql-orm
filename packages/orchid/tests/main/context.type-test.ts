import { expectTypeOf, test } from "bun:test"

import type { GraphQLResolveInfo } from "graphql"
import * as r from "orchid-graphql"
import { createBaseTable } from "orchid-orm"
import { orchidORM } from "orchid-orm/postgres-js"

const BaseTable = createBaseTable()

class PostTable extends BaseTable {
  readonly table = "post"
  columns = this.setColumns(t => ({
    id: t.identity().primaryKey(),
    text: t.text(),
    parentId: t.integer().nullable(),
  }))
  relations = {
    parent: this.belongsTo(() => PostTable, { columns: ["parentId"], references: ["id"] }),
  }
}

const db = orchidORM({}, { post: PostTable })

interface Context {
  userId: number
}

interface AdminContext extends Context {
  isAdmin: boolean
}

declare const info: GraphQLResolveInfo

declare const enabled: boolean

const { defineTableResolver, createGraphResolver } = r.withContext<Context>()

test("a standalone table preserves the context and checks column, relation and modifier names", () => {
  const Post = defineTableResolver(db.post, {
    extraFilterColumns: ["parentId"],
    modify(query, { context }) {
      expectTypeOf(query).not.toBeAny()
      expectTypeOf(context).toEqualTypeOf<Context>()
      return query.where({ id: context.userId })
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
      parentPost: "parent",
      visibleToUser: "visible",
      computed(query, { context }) {
        expectTypeOf(query).not.toBeAny()
        expectTypeOf(context).toEqualTypeOf<Context>()
        return query
      },
      text: r.field({
        transform: (_text, _post, { context }) => expectTypeOf(context).toEqualTypeOf<Context>(),
      }),
      parent: r.relation({
        modify(query, { context }) {
          expectTypeOf(context).toEqualTypeOf<Context>()
          return query
        },
      }),
      replies: r.page(r.cursor(), {
        modify(query, { context }) {
          expectTypeOf(context).toEqualTypeOf<Context>()
          return query
        },
      }),
    },
  })
  expectTypeOf(createGraphResolver({ Post })).toEqualTypeOf<r.OrchidGraphResolver<Context>>()
})

test("branches can list different fields", () => {
  defineTableResolver(db.post, { fields: enabled ? { body: "text" } : { title: "text", id: true } })
})

test("bound and unbound functions work together", () => {
  createGraphResolver(
    { Post: defineTableResolver(db.post), Reply: r.table(db.post) },
    { allowAllFields: true },
  )
  expectTypeOf(r.graph({ Post: defineTableResolver(db.post) })).toEqualTypeOf<
    r.OrchidGraphResolver<Context>
  >()
})

test("a graph infers the context that satisfies all its tables", () => {
  const Any = r.table(db.post)
  const User = defineTableResolver(db.post)
  const Admin = r.withContext<AdminContext>().defineTableResolver(db.post)
  expectTypeOf(r.graph({ Any, User })).toEqualTypeOf<r.OrchidGraphResolver<Context>>()
  expectTypeOf(r.graph({ User, Any })).toEqualTypeOf<r.OrchidGraphResolver<Context>>()
  expectTypeOf(r.graph({ User, Admin })).toEqualTypeOf<r.OrchidGraphResolver<AdminContext>>()
  expectTypeOf(r.graph({ Admin, User })).toEqualTypeOf<r.OrchidGraphResolver<AdminContext>>()
})

test("a graph accepts tables of different contexts with a type that satisfies both", () => {
  const Tenant = r.withContext<{ tenant: string }>().defineTableResolver(db.post)
  r.graph<Context & { tenant: string }>({ User: defineTableResolver(db.post), Tenant })
})

test("the graph in a callback takes only its context", () => {
  defineTableResolver(db.post, {
    modify(query, { graph, context }) {
      void graph.resolve(db.post, { context, info })
      // @ts-expect-error the graph needs userId
      void graph.resolve(db.post, { context: { tenant: "a" }, info })
      return query
    },
  })
})

test("a table rejects names that it does not have", () => {
  // @ts-expect-error the table has no txet column
  defineTableResolver(db.post, { fields: { body: "txet" } })
  // @ts-expect-error the table has no txet column
  defineTableResolver(db.post, { extraFilterColumns: ["txet"] })
  defineTableResolver(db.post, {
    modifiers: { visible: query => query },
    fields: {
      // @ts-expect-error only declared modifiers are available
      visibleToUser: "visble",
    },
  })
})

test("a graph rejects a table that needs another context", () => {
  // @ts-expect-error the context has no tenant
  createGraphResolver({ Post: r.withContext<{ tenant: string }>().defineTableResolver(db.post) })
  // @ts-expect-error the context has no tenant
  r.graph<Context>({ Post: r.table<{ tenant: string }>(db.post) })
})
