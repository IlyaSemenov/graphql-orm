// Shared tests of the keys that the filters of a type accept.

import { describe, expect, test } from "bun:test"

import type { GraphQLResolveInfo } from "graphql"
import { buildSchema, graphql } from "graphql"

const schema = buildSchema(`
  scalar Filter

  type User {
    id: Int!
    posts(filter: Filter): [Post!]!
    posts_page(filter: Filter): PostPage!
  }

  type Post {
    id: Int!
  }

  type PostPage {
    nodes(filter: Filter): [Post!]!
    cursor: String
  }

  type Query {
    posts(filter: Filter): [Post!]!
    posts_page(filter: Filter): PostPage!
    user: User!
    users(filter: Filter): [User!]!
  }
`)

/** The options of the `Post` type under test. */
export interface PostOptions {
  allowAllFields?: boolean
  restrictFilters?: boolean
  fields?: Record<string, any>
  modifiers?: Record<string, (query: any, value: any) => any>
  extraFilterColumns?: ("title" | "text" | "operator_id")[]
}

/** The options of the graph under test. */
export interface GraphOptions {
  allowAllFields?: boolean
  restrictFilters?: boolean
}

/** Resolvers of the root fields. */
export interface FilterKeysResolvers {
  /** Loads a list of all posts. */
  posts(info: GraphQLResolveInfo): unknown
  /** Loads a page of all posts. */
  posts_page(info: GraphQLResolveInfo): unknown
  /** Loads the user. */
  user(info: GraphQLResolveInfo): unknown
  /** Loads a list of all users. */
  users(info: GraphQLResolveInfo): unknown
}

/** A graph under test. */
export interface FilterKeysOptions {
  /** `r.field` of the package. */
  field: (options: { tableField?: string; modify?: any; transform?: any }) => unknown
  createResolvers(postOptions: PostOptions, graphOptions?: GraphOptions): FilterKeysResolvers
}

/** Each place of a filter, with the query that filters posts there. */
const places = [
  ["a list", "posts(filter: $filter) { id }"],
  ["a page", "posts_page(filter: $filter) { nodes { id } }"],
  ["the nodes of a page", "posts_page { nodes(filter: $filter) { id } }"],
  ["a relation", "user { posts(filter: $filter) { id } }"],
  ["a relation page", "user { posts_page(filter: $filter) { nodes { id } } }"],
] as const

/**
 * Tests a graph with the schema above.
 * All lists, relations, and pages have filters enabled; `User` lists all its fields in `fields`.
 * The only user has the posts 1 and 2, with the titles "a" and "b", the texts "b" and "a", and the operators 10 and 20.
 */
export function testFilterKeys({ field, createResolvers }: FilterKeysOptions) {
  /** Runs a query with a filter in `$filter`, or throws its first error. */
  async function request(resolvers: FilterKeysResolvers, selection: string, filter: object) {
    const { data, errors } = await graphql({
      schema,
      source: `query ($filter: Filter) { ${selection} }`,
      variableValues: { filter },
      rootValue: Object.fromEntries(
        Object.entries(resolvers).map(([name, resolve]) => [
          name,
          (_args: unknown, _context: unknown, info: GraphQLResolveInfo) => resolve(info),
        ]),
      ),
    })
    if (errors) {
      throw errors[0]!
    }
    return data as any
  }

  /** Returns the IDs of the posts that match a filter; in these tests, the graph has `restrictFilters: true` by default. */
  async function getIds(
    filter: object,
    postOptions: PostOptions,
    graphOptions: GraphOptions = { restrictFilters: true },
    selection: string = places[0][1],
  ): Promise<number[]> {
    const data = await request(createResolvers(postOptions, graphOptions), selection, filter)
    const posts = (data.user ?? data).posts ?? (data.user ?? data).posts_page.nodes
    return posts.map(({ id }: { id: number }) => id)
  }

  const byOperator = (query: any, id: number) => query.where({ operator_id: id })

  describe.each(places)("filter on %s", (_name, selection) => {
    const options: PostOptions = { fields: { id: true, title: true }, modifiers: { byOperator } }
    const getPlaceIds = (filter: object, graphOptions?: GraphOptions) =>
      getIds(filter, options, graphOptions, selection)

    test("accepts fields and modifiers", async () => {
      expect(await getPlaceIds({ title: "b" })).toEqual([2])
      expect(await getPlaceIds({ id__in: [1, 2], title__in: ["a"] })).toEqual([1])
      expect(await getPlaceIds({ byOperator: 20 })).toEqual([2])
    })

    test("accepts a column that no field exposes", async () => {
      expect(await getPlaceIds({ operator_id: 20 }, {})).toEqual([2])
    })

    test("rejects a column that no field exposes with restrictFilters", async () => {
      await expect(getPlaceIds({ title: "b", operator_id: 20 })).rejects.toThrow(
        'Invalid filter: unknown key "operator_id" for type Post.',
      )
    })

    test("accepts every column with restrictFilters and allowAllFields", async () => {
      const graphOptions = { restrictFilters: true, allowAllFields: true }
      expect(await getPlaceIds({ operator_id: 20 }, graphOptions)).toEqual([2])
    })
  })

  describe("restrictFilters", () => {
    const fields = { id: true }

    test("off leaves every key the name of a column", async () => {
      const options: PostOptions = {
        fields: { id: true, text: "title", title: field({ transform: () => null }) },
      }
      expect(await getIds({ text: "a" }, options, {})).toEqual([2])
      expect(await getIds({ title: "b" }, options, {})).toEqual([2])
    })

    test("restricts the filters of one type", async () => {
      await expect(
        getIds({ operator_id: 20 }, { fields, restrictFilters: true }, {}),
      ).rejects.toThrow('unknown key "operator_id"')
    })

    test("of the type overrides the graph setting", async () => {
      expect(await getIds({ operator_id: 20 }, { fields, restrictFilters: false })).toEqual([2])
    })
  })

  describe("keys of a restricted filter", () => {
    test("are the names of renamed fields rather than of their columns", async () => {
      const options: PostOptions = {
        fields: { id: true, heading: "title", body: field({ tableField: "text" }) },
      }
      expect(await getIds({ heading: "b" }, options)).toEqual([2])
      expect(await getIds({ body__in: ["b"] }, options)).toEqual([1])
      await expect(getIds({ title: "b" }, options)).rejects.toThrow('unknown key "title"')
    })

    test("refer to the field when it has the name of another column", async () => {
      expect(await getIds({ text: "a" }, { fields: { id: true, text: "title" } })).toEqual([1])
    })

    test.each<[string, () => unknown]>([
      ["a function", () => (query: unknown) => query],
      ["modify", () => field({ modify: (query: unknown) => query })],
      ["transform", () => field({ transform: () => null })],
      ["the name of a modifier", () => "byOperator"],
    ])("do not include a field resolved with %s", async (_name, createField) => {
      const options: PostOptions = {
        fields: { id: true, title: createField() },
        modifiers: { byOperator },
      }
      await expect(getIds({ title: "a" }, options)).rejects.toThrow('unknown key "title"')
    })

    test("do not include relations", async () => {
      const resolvers = createResolvers({}, { restrictFilters: true })
      expect(await request(resolvers, "users(filter: $filter) { id }", { id: 1 })).toEqual({
        users: [{ id: 1 }],
      })
      await expect(
        request(resolvers, "users(filter: $filter) { id }", { posts: 1 }),
      ).rejects.toThrow('Invalid filter: unknown key "posts" for type User.')
    })

    test("include a modifier with the name of a computed or transformed field", async () => {
      const options: PostOptions = {
        fields: { id: true, title: field({ transform: () => null }) },
        modifiers: { title: (query, title) => query.where({ title }) },
      }
      expect(await getIds({ title: "b" }, options)).toEqual([2])
    })

    test("give the same error for a hidden column and for a missing one", async () => {
      for (const key of ["operator_id", "operator_id__in", "missing", "missing__in", "__in", ""]) {
        await expect(getIds({ [key]: [1] }, { fields: { id: true } })).rejects.toThrow(
          `Invalid filter: unknown key "${key}" for type Post.`,
        )
      }
    })

    test("do not reveal the column of a renamed field in the error of an operator", async () => {
      const error = await getIds(
        { heading__foo: "a" },
        { fields: { id: true, heading: "title" } },
      ).catch(error => error)
      expect(error).toBeInstanceOf(Error)
      expect(error.message).toContain("foo")
      expect(error.message).not.toContain("title")
    })
  })

  describe("extraFilterColumns", () => {
    test("adds a column that no field exposes", async () => {
      const options: PostOptions = { fields: { id: true }, extraFilterColumns: ["operator_id"] }
      expect(await getIds({ operator_id: 20 }, options)).toEqual([2])
      expect(await getIds({ operator_id__in: [10] }, options)).toEqual([1])
      expect(await getIds({ id: 1 }, options)).toEqual([1])
      await expect(getIds({ title: "a" }, options)).rejects.toThrow('unknown key "title"')
    })

    test("adds the column of a transformed field", async () => {
      const fields = { id: true, title: field({ transform: () => null }) }
      expect(await getIds({ title: "b" }, { fields, extraFilterColumns: ["title"] })).toEqual([2])
    })

    test("takes precedence over a renamed field with the name of the column", async () => {
      const options: PostOptions = {
        fields: { id: true, text: "title" },
        extraFilterColumns: ["text"],
      }
      expect(await getIds({ text: "a" }, options)).toEqual([2])
      expect(await getIds({ text: "a" }, { ...options, allowAllFields: true })).toEqual([2])
    })
  })

  describe("a restricted filter accepts every column", () => {
    test("without fields", async () => {
      expect(await getIds({ operator_id: 20 }, {})).toEqual([2])
    })

    test("with allowAllFields of the type", async () => {
      const options: PostOptions = { allowAllFields: true, fields: { id: true } }
      expect(await getIds({ operator_id: 20 }, options)).toEqual([2])
    })

    test("unless the type overrides allowAllFields of the graph", async () => {
      const options: PostOptions = { allowAllFields: false, fields: { id: true } }
      const graphOptions = { restrictFilters: true, allowAllFields: true }
      await expect(getIds({ operator_id: 20 }, options, graphOptions)).rejects.toThrow(
        'unknown key "operator_id"',
      )
    })

    test("along with the names of renamed fields", async () => {
      const options: PostOptions = { allowAllFields: true, fields: { heading: "title" } }
      expect(await getIds({ heading: "b" }, options)).toEqual([2])
      expect(await getIds({ title: "b" }, options)).toEqual([2])
    })

    test("including the column of a transformed field", async () => {
      const fields = { title: field({ transform: () => null }) }
      expect(await getIds({ title: "b" }, { allowAllFields: true, fields })).toEqual([2])
    })
  })
}
