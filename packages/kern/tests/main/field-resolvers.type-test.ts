import { describe, expectTypeOf, test } from "bun:test"

import * as r from "@kern-orm/graphql"
import type { AnySelectQuery } from "kern-orm"

import { db } from "../setup"

interface Context {
  userId: number
}

declare const enabled: boolean
declare const name: string

describe("r.field", () => {
  test("modify receives a query of the table, and transform receives the selected value", () => {
    r.graph<Context>({
      Post: r.table(db.post, {
        fields: {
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
          author_details: r.field({
            modify: query =>
              query.select(post => ({
                author_details: post.author.select(author => ({
                  name: author.name,
                  posts: author.posts.select("id"),
                })),
              })),
            transform: author =>
              expectTypeOf(author).toEqualTypeOf<{
                name: string
                posts: { id: number }[]
              } | null>(),
          }),
          text_or_id: r.field({
            modify: query =>
              enabled
                ? query.select(post => ({ text_or_id: post.text }))
                : query.select(post => ({ text_or_id: post.id })),
            transform: value => expectTypeOf(value).toEqualTypeOf<string | number>(),
          }),
        },
      }),
    })
  })

  test("transform receives the value of the column", () => {
    r.table(db.post, {
      fields: {
        text: r.field({ transform: text => expectTypeOf(text).toEqualTypeOf<string>() }),
        stars: r.field({
          tableField: "rating",
          transform: rating => expectTypeOf(rating).toEqualTypeOf<number | null>(),
        }),
      },
    })
  })

  test("transform receives either value when modify can be undefined", () => {
    r.table(db.post, {
      fields: {
        text: r.field({
          modify: enabled ? query => query.select(post => ({ text: post.id })) : undefined,
          transform: value => expectTypeOf(value).toEqualTypeOf<string | number>(),
        }),
        stars: r.field({
          tableField: "rating",
          ...(enabled && {
            modify: (query: typeof db.post) => query.select(post => ({ stars: post.text })),
          }),
          transform: value => expectTypeOf(value).toEqualTypeOf<string | number | null>(),
        }),
      },
    })
  })

  test("transform before modify receives a value of the type any", () => {
    r.table(db.post, {
      fields: {
        text: r.field({
          transform: text => expectTypeOf(text).toBeAny(),
          modify: query => query.select(post => ({ text: post.id })),
        }),
      },
    })
  })

  test("rejects mistakes in modify", () => {
    r.table(db.post, {
      fields: {
        // @ts-expect-error the table has no such column
        a: r.field({ modify: query => query.select("txet") }),
        // @ts-expect-error the table has no such column
        b: r.field({ modify: query => query.select(post => ({ b: post.txet })) }),
        // @ts-expect-error the related table has no such column
        c: r.field({ modify: q => q.select(p => ({ c: p.author.select(u => ({ x: u.text })) })) }),
        // @ts-expect-error take has no arguments
        d: r.field({ modify: query => query.take(2) }),
        // @ts-expect-error modify must return a query
        e: r.field({ modify: () => 1 }),
      },
    })
  })

  test("rejects a transform of another type", () => {
    r.table(db.post, {
      fields: {
        // @ts-expect-error the column is a string
        text: r.field({ transform: (text: number) => text }),
        // @ts-expect-error the column can be null
        rating: r.field({ transform: (rating: number) => rating }),
        // @ts-expect-error modify does not select the field
        a: r.field({ modify: query => query.select("id"), transform: a => a.length }),
        // @ts-expect-error the table has no column with the name of the field
        b: r.field({ transform: b => b.length }),
      },
    })
  })

  test("tableField accepts only columns", () => {
    r.table(db.post, {
      fields: {
        body: r.field({ tableField: "text" }),
        // @ts-expect-error the table has no such column
        a: r.field({ tableField: "txet" }),
        // @ts-expect-error a relation is not a column
        b: r.field({ tableField: "author" }),
      },
    })
  })
})

describe("r.relation and r.page", () => {
  test("modify receives a query of the relation named like the field", () => {
    r.graph<Context>({
      Post: r.table(db.post, {
        fields: {
          author: r.relation({
            modify(query, { context }) {
              expectTypeOf(query.table).toEqualTypeOf(db.user.table)
              expectTypeOf(context).toEqualTypeOf<Context>()
              return query.where(user => user.posts.where({ authorId: context.userId }).exists())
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
      }),
    })
  })

  test("modify receives a query of the relation that tableField names", () => {
    r.table(db.post, {
      fields: {
        writer: r.relation({
          tableField: "author",
          modify: query => query.where({ name: "Alice" }),
        }),
        // `tableField` takes precedence over the relation named like the field.
        author: r.relation({
          tableField: "tags",
          modify(query) {
            expectTypeOf(query.table).toEqualTypeOf(db.tag.table)
            return query
          },
        }),
        labels: r.page(r.cursor(), {
          tableField: "tags",
          modify: query => query.orderBy("name"),
        }),
        author_or_editor: r.relation({
          tableField: enabled ? "author" : "editor",
          modify: query => query.where({ name: "Alice" }),
        }),
      },
    })
  })

  test("rejects mistakes in modify", () => {
    r.table(db.post, {
      fields: {
        // @ts-expect-error the related table has no such column
        author: r.relation({ modify: query => query.where({ text: "a" }) }),
        // @ts-expect-error the related table has no such column
        tags: r.page(r.cursor(), { modify: query => query.where({ text: "a" }) }),
        // @ts-expect-error the table has no relation with the name of the field
        a: r.relation({ modify: query => query.orderBy("id") }),
        // @ts-expect-error the table has no relation with the name of the field
        b: r.page(r.cursor(), { modify: query => query.orderBy("id") }),
      },
    })
  })

  test("tableField accepts only relations", () => {
    r.table(db.post, {
      fields: {
        // @ts-expect-error the table has no such relation
        a: r.relation({ tableField: "posts" }),
        // @ts-expect-error a column is not a relation
        b: r.relation({ tableField: "text" }),
        // @ts-expect-error a column is not a relation
        c: r.page(r.cursor(), { tableField: "text" }),
      },
    })
  })
})

test("branches can list different fields", () => {
  r.table(db.post, {
    fields: enabled
      ? { text: r.field({ modify: query => query.select("text") }) }
      : { author: r.relation({ modify: query => query.where({ name: "Alice" }) }) },
  })
  r.table(db.post, {
    fields: {
      id: true,
      ...(enabled && { text: r.field({ modify: query => query.select("text") }) }),
    },
  })
})

test("a field with a computed name keeps the types of the table", () => {
  r.table(db.post, {
    fields: {
      [name]: query => query.select("text"),
      [`${name}_field`]: r.field({
        modify(query) {
          expectTypeOf(query).toEqualTypeOf(db.post)
          return query.select(post => ({ [name]: post.text }))
        },
        transform: value => expectTypeOf(value).toBeAny(),
      }),
      [`${name}_relation`]: r.relation({
        tableField: "author",
        modify: query => query.where({ name: "Alice" }),
      }),
      // The relation is unknown until the query runs.
      [`${name}_unknown`]: r.relation({
        modify(query) {
          expectTypeOf(query).toEqualTypeOf<AnySelectQuery>()
          return query
        },
      }),
    },
  })
  // @ts-expect-error the table has no such column
  r.table(db.post, { fields: { [name]: "txet" } })
})

test("a resolver declared separately fits any table and context", () => {
  const upperCase = r.field({ transform: (value: string) => value.toUpperCase() })
  const newest = r.relation({
    modify(query) {
      expectTypeOf(query).toEqualTypeOf<AnySelectQuery>()
      return query.orderBy({ id: "desc" })
    },
  })
  const page = r.page(r.cursor())
  r.graph<Context>({
    User: r.table(db.user, { fields: { name: upperCase, posts: newest } }),
    Post: r.table(db.post, { fields: { text: upperCase, author: newest, tags: page } }),
  })
})

test("an explicit context of the table gives general queries", () => {
  r.table<Context>(db.post, {
    fields: {
      a: r.field({
        modify(query, { context }) {
          expectTypeOf(query).toEqualTypeOf<AnySelectQuery>()
          expectTypeOf(context).toEqualTypeOf<Context>()
          return query
        },
        transform: value => expectTypeOf(value).toBeAny(),
      }),
      b: r.relation({ tableField: "author", modify: query => query.where({ name: "Alice" }) }),
    },
  })
})
