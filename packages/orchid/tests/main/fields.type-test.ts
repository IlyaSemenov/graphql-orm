import { expectTypeOf, test } from "bun:test"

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

declare const enabled: boolean

test("mixed field mappings use columns, relations, configured modifiers and typed callbacks", () => {
  r.graph<{ userId: number }>({
    Post: r.table(db.post, {
      fields: {
        id: true,
        body: "text",
        qualifiedBody: "post.text",
        parentPost: "parent",
        visibleToUser: "visible",
        computed(query, { context }) {
          expectTypeOf(query).not.toBeAny()
          expectTypeOf(context).toEqualTypeOf<{ userId: number }>()
          return query
        },
      },
      modifiers: {
        visible(query, _value, { context }) {
          expectTypeOf(context.userId).toEqualTypeOf<number>()
          return query
        },
      },
    }),
  })
})

test("field mappings recognize names of conditionally configured modifiers", () => {
  r.graph<{ userId: number }>({
    Post: r.table(db.post, {
      modifiers: enabled
        ? {
            visible(query, _value, { context }) {
              expectTypeOf(context).toEqualTypeOf<{ userId: number }>()
              return query
            },
          }
        : {},
      fields: {
        visibleToUser: enabled ? "visible" : "text",
        // @ts-expect-error conditional modifiers still have known names
        invalid: enabled ? "visble" : "text",
      },
    }),
  })
})

test("conditional field mappings check the fields supplied in each branch", () => {
  r.table(db.post, { fields: enabled ? { body: "text" } : {} })
  r.table(db.post, { fields: enabled ? { id: true } : {} })

  const configured = { title: "text" }
  r.graph<{ userId: number }>({
    Post: r.table(db.post, {
      fields: enabled
        ? { body: "text" }
        : {
            title: configured.title,
            computed(query, { context }) {
              expectTypeOf(context).toEqualTypeOf<{ userId: number }>()
              return query
            },
          },
    }),
  })
  r.table(db.post, {
    // @ts-expect-error the table has no txet column
    fields: enabled ? { title: configured.title } : { body: "txet" },
  })
  r.table(db.post, {
    // @ts-expect-error a field present in the mapping needs a resolver
    fields: enabled ? { id: true } : { id: true, body: undefined },
  })
})

test("separately configured mappings accept widened column names", () => {
  const fields = { body: "text" }
  r.table(db.post, { fields })
  r.table(db.post, {
    fields: {
      body: fields.body,
      // @ts-expect-error a dynamic mapping does not broaden an independent literal
      invalid: "none",
    },
  })
})

test("field mappings cannot introduce source names", () => {
  r.table(db.post, {
    fields: {
      id: true,
      computed: query => query,
      // @ts-expect-error the table has no txet column
      body: "txet",
    },
  })
  r.table(db.post, {
    modifiers: { visible: query => query },
    fields: {
      // @ts-expect-error only declared modifiers are available
      visibleToUser: "visble",
    },
  })
})

test("extraFilterColumns accepts only column names", () => {
  r.table(db.post, { fields: { id: true }, extraFilterColumns: ["text"] })
  // @ts-expect-error the table has no txet column
  r.table(db.post, { extraFilterColumns: ["txet"] })
  // @ts-expect-error a relation is not a column
  r.table(db.post, { extraFilterColumns: ["parent"] })
  r.table<{ userId: number }>(db.post, { extraFilterColumns: ["text"] })
})

test("an explicitly supplied context still types resolver callbacks", () => {
  r.table<{ userId: number }>(db.post, {
    fields: {
      computed: (query, { context }) => {
        expectTypeOf(context.userId).toEqualTypeOf<number>()
        return query
      },
    },
    modifiers: {
      visible(query, _value, { context }) {
        expectTypeOf(context.userId).toEqualTypeOf<number>()
        return query
      },
    },
  })
})
