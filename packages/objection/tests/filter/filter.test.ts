import { expect, test } from "bun:test"

import type { QueryBuilder } from "objection"
import { Model, ref } from "objection"
import type { FilterModifiers, FilterValue } from "objection-graphql-resolver"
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

const modifiers: FilterModifiers = {
  search: (query, term: string) => query.where({ text: { contains: `%${term}%` } }),
}

test("filter by id", async () => {
  expect(await filterQuery(PostModel.query().select("text"), { author_id: 1 }))
    .toMatchInlineSnapshot(`
    [
      PostModel {
        "text": "Oil price rising.",
      },
      PostModel {
        "text": "Is communism dead yet?",
      },
      PostModel {
        "text": "Good news from China.",
      },
    ]
  `)
})

test("filter by is_draft", async () => {
  expect(await filterQuery(PostModel.query().select("id"), { is_draft: true }))
    .toMatchInlineSnapshot(`
    [
      PostModel {
        "id": 6,
      },
    ]
  `)
})

test("filter by id__in", async () => {
  expect(await filterQuery(PostModel.query().select("id"), { id__in: [3, 5] }))
    .toMatchInlineSnapshot(`
    [
      PostModel {
        "id": 3,
      },
      PostModel {
        "id": 5,
      },
    ]
  `)
})

test("filter by id__lt", async () => {
  expect(await filterQuery(PostModel.query().select("id"), { id__lt: 3 })).toMatchInlineSnapshot(`
    [
      PostModel {
        "id": 1,
      },
      PostModel {
        "id": 2,
      },
    ]
  `)
})

test("filter by id__lte", async () => {
  expect(await filterQuery(PostModel.query().select("id"), { id__lte: 3 })).toMatchInlineSnapshot(`
    [
      PostModel {
        "id": 1,
      },
      PostModel {
        "id": 2,
      },
      PostModel {
        "id": 3,
      },
    ]
  `)
})

test("filter by id__gt", async () => {
  expect(await filterQuery(PostModel.query().select("id"), { id__gt: 4 })).toMatchInlineSnapshot(`
    [
      PostModel {
        "id": 5,
      },
      PostModel {
        "id": 6,
      },
    ]
  `)
})

test("filter by id__gte", async () => {
  expect(await filterQuery(PostModel.query().select("id"), { id__gte: 4 })).toMatchInlineSnapshot(`
    [
      PostModel {
        "id": 4,
      },
      PostModel {
        "id": 5,
      },
      PostModel {
        "id": 6,
      },
    ]
  `)
})

test("filter by text__like", async () => {
  expect(
    await filterQuery(PostModel.query().select("text"), { text__like: "COVID" }),
  ).toMatchInlineSnapshot(`[]`)
})

test("filter by model modifier (published)", async () => {
  expect(await filterQuery(PostModel.query().count(), { published: true }, { modifiers }))
    .toMatchInlineSnapshot(`
    [
      PostModel {
        "count(*)": 5,
      },
    ]
  `)
})

test("filter by parametrized modifier (search)", async () => {
  expect(
    await filterQuery(PostModel.query().select("text"), { search: "news" }, { modifiers }),
  ).toMatchInlineSnapshot(`[]`)
})

test("no filter", async () => {
  expect(await filterQuery(PostModel.query().count(), null)).toMatchInlineSnapshot(`
    [
      PostModel {
        "count(*)": 6,
      },
    ]
  `)
  expect(await filterQuery(PostModel.query().count(), undefined)).toMatchInlineSnapshot(`
    [
      PostModel {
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
