import { expectTypeOf, test } from "bun:test"

import * as r from "@kern-orm/graphql"
import type { GraphQLResolveInfo } from "graphql"
import { from } from "kern-orm"

import { db } from "../setup"

/** A GraphQL object whose fields differ from the columns of the table. */
interface Post {
  id: string
  excerpt: string
}

const graph = r.graph({ Post: r.table(db.post) })

declare const options: { info: GraphQLResolveInfo; context: unknown }

test("the result has the given type", () => {
  expectTypeOf(graph.resolve(db.post, options)).toEqualTypeOf<Promise<unknown>>()
  expectTypeOf(graph.resolve<Post[]>(db.post, options)).toEqualTypeOf<Promise<Post[]>>()
  expectTypeOf(graph.resolve<Post>(db.post.find(1), options)).toEqualTypeOf<Promise<Post>>()
  expectTypeOf(graph.resolve<Post | undefined>(db.post.find(1).optional(), options)).toEqualTypeOf<
    Promise<Post | undefined>
  >()
  expectTypeOf(graph.resolve<Post | null>(db.post.find(1).nullable(), options)).toEqualTypeOf<
    Promise<Post | null>
  >()
  expectTypeOf(graph.resolve<Post[] | null>(db.post, options)).toEqualTypeOf<
    Promise<Post[] | null>
  >()
  expectTypeOf(graph.resolve<readonly Post[]>(db.post, options)).toEqualTypeOf<
    Promise<readonly Post[]>
  >()
})

test("the result has the type that its context expects", () => {
  void ((): Promise<Post> => graph.resolve(db.post.find(1), options))
  void (async (): Promise<Post[]> => await graph.resolve(db.post.where({ id: 1 }), options))
  // @ts-expect-error one record is not a list
  void ((): Promise<Post[]> => graph.resolve(db.post.find(1), options))
})

test("a path that the client can omit gives undefined", () => {
  expectTypeOf(graph.resolve<Post>(db.post.find(1), { ...options, path: ["post"] })).toEqualTypeOf<
    Promise<Post | undefined>
  >()
})

test("the query matches the cardinality of the expected result", () => {
  // @ts-expect-error a list is not one record
  void graph.resolve<Post>(db.post, options)
  // @ts-expect-error the record can be missing
  void graph.resolve<Post>(db.post.find(1).optional(), options)
  // @ts-expect-error one record is not a list
  void graph.resolve<Post[]>(db.post.find(1), options)
  // @ts-expect-error one record is not a list, also when the list can be missing
  void graph.resolve<Post[] | null>(db.post.find(1), options)
  // @ts-expect-error one record is not a read-only list
  void graph.resolve<readonly Post[]>(db.post.find(1), options)
  // @ts-expect-error a missing record is undefined
  void graph.resolve<Post | null>(db.post.find(1).optional(), options)
  // @ts-expect-error a missing record is null
  void graph.resolve<Post | undefined>(db.post.find(1).nullable(), options)
  // @ts-expect-error a list is not one record or its absence
  void graph.resolve<Post | null>(db.post, options)
})

test("the query gives records", () => {
  // @ts-expect-error count gives a number
  void graph.resolve(db.post.count(), options)
  // @ts-expect-error get gives a value of a column
  void graph.resolve(db.post.get("text"), options)
  // @ts-expect-error pluck gives a list of values
  void graph.resolve(db.post.pluck("text"), options)
})

test("the query belongs to a Db", () => {
  // @ts-expect-error nothing executes the query
  void graph.resolve(from(db.post.table), options)
})

test("a page is a promise", () => {
  expectTypeOf(graph.resolvePage(db.post, r.cursor(), options)).toEqualTypeOf<Promise<any>>()
  // @ts-expect-error one record has no pages
  void graph.resolvePage(db.post.find(1), r.cursor(), options)
})

test("a paginator of a root page can run the query", () => {
  void graph.resolvePage(
    db.post,
    { path: ["nodes"], paginate: async query => ({ nodes: await query }) },
    options,
  )
  void graph.resolvePage(
    db.post,
    {
      path: ["nodes"],
      paginate: async query => ({ nodes: await query.map(post => ({ ...post })) }),
    },
    options,
  )
})
