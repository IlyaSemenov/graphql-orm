import { expect, test } from "bun:test"

import type { QueryBuilder } from "objection"
import { Model, ref } from "objection"
import type { FilterModifiers, FilterQueryOptions, FilterValue } from "objection-graphql-resolver"
import { filterQuery } from "objection-graphql-resolver"

import { setupDb } from "../setup"

class UserModel extends Model {
  static tableName = "user"

  static get relationMappings() {
    return {
      posts: {
        relation: Model.HasManyRelation,
        modelClass: PostModel,
        join: { from: "user.id", to: "post.author_id" },
      },
    }
  }

  declare id?: number
  declare name?: string
  declare posts?: PostModel[]
}

class PostModel extends Model {
  static tableName = "post"

  static get relationMappings() {
    return {
      author: {
        relation: Model.BelongsToOneRelation,
        modelClass: UserModel,
        join: { from: "post.author_id", to: "user.id" },
      },
    }
  }

  static modifiers = {
    published(query: QueryBuilder<PostModel>) {
      query.where(ref("post.is_draft"), false)
    },
  }

  declare id?: number
  declare text?: string
  declare is_draft?: boolean
  declare author_id?: number
  declare author?: UserModel
}

const knex = await setupDb()

await knex.schema.createTable("user", user => {
  user.increments("id").notNullable().primary()
  user.string("name").notNullable()
})

await knex.schema.createTable("post", post => {
  post.increments("id").notNullable().primary()
  post.string("text").notNullable()
  post.boolean("is_draft").notNullable().defaultTo(false)
  post.integer("author_id").notNullable().references("user.id")
})

await UserModel.query().insertGraph([{ name: "Alice" }, { name: "Bob" }, { name: "Charlie" }])

await PostModel.query().insertGraph(
  [
    { author_id: 1, text: "Oil price rising." },
    { author_id: 1, text: "Is communism dead yet?" },
    { author_id: 2, text: "Latest COVID news." },
    { author_id: 1, text: "Good news from China." },
    { author_id: 2, text: "COVID vs Flu?" },
    { author_id: 2, text: "This is draft...", is_draft: true },
  ],
  { relate: true },
)

/** Converts the models to plain objects, so that snapshots don't show the internal properties that Objection versions add to models. */
function toJson(models: Model[]) {
  return models.map(model => model.toJSON())
}

const modifiers: FilterModifiers = {
  search: (query, term: string) => query.where({ text: { contains: `%${term}%` } }),
}

test("filter by id", async () => {
  expect(toJson(await filterQuery(PostModel.query().select("text"), { author_id: 1 })))
    .toMatchInlineSnapshot(`
    [
      {
        "text": "Oil price rising.",
      },
      {
        "text": "Is communism dead yet?",
      },
      {
        "text": "Good news from China.",
      },
    ]
  `)
})

test("filter by is_draft", async () => {
  expect(toJson(await filterQuery(PostModel.query().select("id"), { is_draft: true })))
    .toMatchInlineSnapshot(`
    [
      {
        "id": 6,
      },
    ]
  `)
})

test("filter by id__in", async () => {
  expect(toJson(await filterQuery(PostModel.query().select("id"), { id__in: [3, 5] })))
    .toMatchInlineSnapshot(`
    [
      {
        "id": 3,
      },
      {
        "id": 5,
      },
    ]
  `)
})

test("filter by id__lt", async () => {
  expect(toJson(await filterQuery(PostModel.query().select("id"), { id__lt: 3 })))
    .toMatchInlineSnapshot(`
    [
      {
        "id": 1,
      },
      {
        "id": 2,
      },
    ]
  `)
})

test("filter by id__lte", async () => {
  expect(toJson(await filterQuery(PostModel.query().select("id"), { id__lte: 3 })))
    .toMatchInlineSnapshot(`
    [
      {
        "id": 1,
      },
      {
        "id": 2,
      },
      {
        "id": 3,
      },
    ]
  `)
})

test("filter by id__gt", async () => {
  expect(toJson(await filterQuery(PostModel.query().select("id"), { id__gt: 4 })))
    .toMatchInlineSnapshot(`
    [
      {
        "id": 5,
      },
      {
        "id": 6,
      },
    ]
  `)
})

test("filter by id__gte", async () => {
  expect(toJson(await filterQuery(PostModel.query().select("id"), { id__gte: 4 })))
    .toMatchInlineSnapshot(`
    [
      {
        "id": 4,
      },
      {
        "id": 5,
      },
      {
        "id": 6,
      },
    ]
  `)
})

test("filter by text__like", async () => {
  expect(
    toJson(await filterQuery(PostModel.query().select("text"), { text__like: "COVID" })),
  ).toMatchInlineSnapshot(`[]`)
})

test("filter by operators in another letter case", async () => {
  expect(
    toJson(await filterQuery(PostModel.query().select("id"), { id__IN: [3, 5], id__Gt: 3 })),
  ).toEqual([{ id: 5 }])
})

test("filter by model modifier (published)", async () => {
  expect(toJson(await filterQuery(PostModel.query().count(), { published: true }, { modifiers })))
    .toMatchInlineSnapshot(`
    [
      {
        "count(*)": 5,
      },
    ]
  `)
})

test("filter by parametrized modifier (search)", async () => {
  expect(
    toJson(await filterQuery(PostModel.query().select("text"), { search: "news" }, { modifiers })),
  ).toMatchInlineSnapshot(`[]`)
})

test("call a modifier from another one through this", async () => {
  const modifiers: FilterModifiers = {
    author: (query, id: number) => query.where({ author_id: id }),
    constructor(query: any, id: number, context: any) {
      return this.author!(query, id, context)
    },
  }
  const filter = { constructor: 2 } as unknown as FilterValue
  expect(await filterQuery(PostModel.query(), filter, { modifiers }).resultSize()).toBe(3)
})

test("filter by a column whose modifier is undefined", async () => {
  const modifiers = { author_id: undefined } as unknown as FilterModifiers
  expect(await filterQuery(PostModel.query(), { author_id: 2 }, { modifiers }).resultSize()).toBe(3)
})

// A plain object inherits `constructor` from `Object.prototype`.
test("filter by a column named constructor", () => {
  expect(
    filterQuery(PostModel.query(), { constructor: 1 } as unknown as FilterValue)
      .toKnexQuery()
      .toSQL().sql,
  ).toBe("select `post`.* from `post` where `constructor` = ?")
})

test("filter by the listed fields and modifiers only", async () => {
  const options: FilterQueryOptions = {
    fields: { id: true, body: "text" },
    modifiers: { author: (query, id: number) => query.where({ author_id: id }) },
  }
  const getIds = async (filter: FilterValue) => {
    const posts = await filterQuery(PostModel.query().select("id"), filter, options)
    return posts.map(({ id }) => id)
  }
  expect(await getIds({ id__gt: 3, body__like: "%news%" })).toEqual([4])
  expect(await getIds({ body__like: "%news%", author: 1 })).toEqual([4])
  expect(await getIds({ body__like: "%news%", author: 2 })).toEqual([3])
  for (const key of ["text", "author_id__in", "missing", "constructor"]) {
    expect(() => filterQuery(PostModel.query(), { [key]: 1 }, options)).toThrow(
      `Invalid filter: unknown key "${key}".`,
    )
  }
})

test("no filter", async () => {
  expect(toJson(await filterQuery(PostModel.query().count(), null))).toMatchInlineSnapshot(`
    [
      {
        "count(*)": 6,
      },
    ]
  `)
  expect(toJson(await filterQuery(PostModel.query().count(), undefined))).toMatchInlineSnapshot(`
    [
      {
        "count(*)": 6,
      },
    ]
  `)
})

test("invalid filter type", async () => {
  expect(() => filterQuery(PostModel.query().count(), true as unknown as FilterValue)).toThrowError(
    "Invalid filter",
  )
  expect(() =>
    filterQuery(PostModel.query().count(), "published" as unknown as FilterValue),
  ).toThrowError("Invalid filter")
})
