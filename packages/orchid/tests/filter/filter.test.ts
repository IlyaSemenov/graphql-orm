import { expect, test } from "bun:test"

import type { FilterModifiers, FilterValue } from "orchid-graphql"
import { filterQuery } from "orchid-graphql"

import { BaseTable, createDb } from "../setup"

class UserTable extends BaseTable {
  readonly table = "user"

  columns = this.setColumns(t => ({
    id: t.identity().primaryKey(),
    name: t.text(),
  }))

  relations = {
    posts: this.hasMany(() => PostTable, {
      columns: ["id"],
      references: ["author_id"],
    }),
  }
}

class PostTable extends BaseTable {
  readonly table = "post"

  columns = this.setColumns(t => ({
    id: t.identity().primaryKey(),
    text: t.text(),
    author_id: t.integer(),
    is_draft: t.boolean().default(false),
  }))
}

const db = await createDb({
  post: PostTable,
  user: UserTable,
})

await db.$query`
  create table "user" (
    id serial primary key,
    name varchar(100) not null
  );
  create table post (
    id serial primary key,
    text text not null,
    author_id integer not null,
    is_draft boolean default false
  );
`

await db.user.createMany([{ name: "Alice" }, { name: "Bob" }, { name: "Charlie" }])

await db.post.createMany([
  { author_id: 1, text: "Oil price rising." },
  { author_id: 1, text: "Is communism dead yet?" },
  { author_id: 2, text: "Latest COVID news." },
  { author_id: 1, text: "Good news from China." },
  { author_id: 2, text: "COVID vs Flu?" },
  { author_id: 2, text: "This is draft...", is_draft: true },
])

const modifiers: FilterModifiers = {
  published: query => query.where({ is_draft: false }),
  search: (query, term: string) => query.where({ text: { contains: term } }),
}

async function asArray<T>(query: PromiseLike<T[]>): Promise<T[]> {
  return [...(await query)]
}

test("filter by id", async () => {
  expect(await asArray(filterQuery(db.post.pluck("text"), { author_id: 1 })))
    .toMatchInlineSnapshot(`
    [
      "Oil price rising.",
      "Is communism dead yet?",
      "Good news from China.",
    ]
  `)
})

test("filter by is_draft", async () => {
  expect(await asArray(filterQuery(db.post.pluck("text"), { is_draft: true })))
    .toMatchInlineSnapshot(`
    [
      "This is draft...",
    ]
  `)
})

test("filter by id__in", async () => {
  expect(await asArray(filterQuery(db.post.pluck("id"), { id__in: [3, 5] })))
    .toMatchInlineSnapshot(`
    [
      3,
      5,
    ]
  `)
})

test("filter by id__lt", async () => {
  expect(await asArray(filterQuery(db.post.pluck("id"), { id__lt: 3 }))).toMatchInlineSnapshot(`
    [
      1,
      2,
    ]
  `)
})

test("filter by id__lte", async () => {
  expect(await asArray(filterQuery(db.post.pluck("id"), { id__lte: 3 }))).toMatchInlineSnapshot(`
    [
      1,
      2,
      3,
    ]
  `)
})

test("filter by id__gt", async () => {
  expect(await asArray(filterQuery(db.post.pluck("id"), { id__gt: 4 }))).toMatchInlineSnapshot(`
    [
      5,
      6,
    ]
  `)
})

test("filter by id__gte", async () => {
  expect(await asArray(filterQuery(db.post.pluck("id"), { id__gte: 4 }))).toMatchInlineSnapshot(`
    [
      4,
      5,
      6,
    ]
  `)
})

test("filter by text__contains", async () => {
  expect(await asArray(filterQuery(db.post.pluck("text"), { text__contains: "COVID" })))
    .toMatchInlineSnapshot(`
    [
      "Latest COVID news.",
      "COVID vs Flu?",
    ]
  `)
})

test("filter by a column of a subquery", async () => {
  const posts = db.$from(db.post.select({ title: "text" }))
  expect(await asArray(filterQuery(posts, { title__contains: "flu" }))).toEqual([
    { title: "COVID vs Flu?" },
  ])
})

test("filter by modifier (published)", async () => {
  expect(
    await filterQuery(db.post.count(), { published: true }, { modifiers }),
  ).toMatchInlineSnapshot(`5`)
})

test("filter by parametrized modifier (search)", async () => {
  expect(await asArray(filterQuery(db.post.pluck("text"), { search: "news" }, { modifiers })))
    .toMatchInlineSnapshot(`
    [
      "Latest COVID news.",
      "Good news from China.",
    ]
  `)
})

test("no filter", async () => {
  expect(await filterQuery(db.post.count(), null)).toMatchInlineSnapshot(`6`)
  expect(await filterQuery(db.post.count(), undefined)).toMatchInlineSnapshot(`6`)
})

test("invalid filter type", async () => {
  expect(() => filterQuery(db.post.count(), true as unknown as FilterValue)).toThrowError(
    "Invalid filter",
  )
  expect(() => filterQuery(db.post.count(), "published" as unknown as FilterValue)).toThrowError(
    "Invalid filter",
  )
})

test("filter by an unknown column", async () => {
  expect(() => filterQuery(db.post, { title: "COVID" })).toThrowError(
    "Invalid filter: unknown column title.",
  )
  expect(() => filterQuery(db.post, { constructor: 1 } as unknown as FilterValue)).toThrowError(
    "Invalid filter: unknown column constructor.",
  )
})

test("pass a custom scalar instance unchanged to a modifier", () => {
  // The properties of such an instance can refer to each other.
  class Term {
    self = this
  }
  const term = new Term()
  const received: unknown[] = []
  filterQuery(db.post, { search: term } as unknown as FilterValue, {
    modifiers: {
      search: (query, value) => {
        received.push(value)
        return query
      },
    },
  })
  expect(received.length).toBe(1)
  expect(received[0]).toBe(term)
})
