// Shared tests of the page size that a cursor paginator accepts.

import { describe, expect, test } from "bun:test"

import type { GraphQLResolveInfo } from "graphql"
import { buildSchema, graphql } from "graphql"

const schema = buildSchema(`
  type User {
    id: Int!
    posts(cursor: String, take: Int): PostPage!
  }

  type Post {
    id: Int!
  }

  type PostPage {
    nodes: [Post!]!
    cursor: String
  }

  type Query {
    posts(cursor: String, take: Int): PostPage!
    # the same page with a schema that does not check that the size is an integer
    posts_by_float(cursor: String, take: Float): PostPage!
    user: User!
  }
`)

/** The options of `r.cursor` under test. */
export interface PageSizeOptions {
  take?: number
  maxTake?: number
}

/** Resolvers of the root fields. */
export interface PageSizeResolvers {
  /** Loads a page of all posts. */
  posts(info: GraphQLResolveInfo): unknown
  /** Loads the user, whose `posts` are a page. */
  user(info: GraphQLResolveInfo): unknown
}

/**
 * Tests the page sizes of a graph with the schema above.
 * Both root and relation pages of `createResolvers` use `r.cursor` with the given options and are ordered by ID.
 * The only user has the posts 1 to 12.
 */
export function testPageSize(createResolvers: (options: PageSizeOptions) => PageSizeResolvers) {
  /** Returns the number of nodes in a root or relation page. */
  async function countNodes(options: PageSizeOptions, page: string, isRelation = false) {
    const resolvers = createResolvers(options)
    const loadPosts = (_args: unknown, _context: unknown, info: GraphQLResolveInfo) =>
      resolvers.posts(info)
    const selection = `page: ${page} { nodes { id } cursor }`
    const { data, errors } = await graphql({
      schema,
      source: isRelation ? `{ user { ${selection} } }` : `{ ${selection} }`,
      rootValue: {
        posts: loadPosts,
        posts_by_float: loadPosts,
        user: (_args: unknown, _context: unknown, info: GraphQLResolveInfo) => resolvers.user(info),
      },
    })
    if (errors) {
      throw errors[0]!
    }
    const { nodes } = ((isRelation ? data!.user : data) as any).page
    return nodes.length
  }

  describe.each([
    ["root page", false],
    ["relation page", true],
  ])("size of a %s", (_name, isRelation) => {
    const count = (options: PageSizeOptions, page: string) => countNodes(options, page, isRelation)

    test("uses the paginator's take when the client omits it", async () => {
      expect(await count({ take: 2, maxTake: 3 }, "posts")).toBe(2)
      expect(await count({ take: 2, maxTake: 3 }, "posts(take: null)")).toBe(2)
    })

    test("uses the client's take up to maxTake", async () => {
      expect(await count({ take: 2, maxTake: 3 }, "posts(take: 1)")).toBe(1)
      expect(await count({ take: 2, maxTake: 3 }, "posts(take: 3)")).toBe(3)
    })

    test("has no limit without maxTake", async () => {
      expect(await count({ take: 2 }, "posts(take: 12)")).toBe(12)
    })

    test("cannot exceed maxTake", async () => {
      await expect(count({ take: 2, maxTake: 3 }, "posts(take: 4)")).rejects.toThrow(
        "take must not exceed 3.",
      )
    })

    test.each([0, -1, -2])("cannot be %d", async take => {
      for (const options of [{ take: 2 }, { take: 2, maxTake: 3 }]) {
        await expect(count(options, `posts(take: ${take})`)).rejects.toThrow(
          "take must be a positive integer.",
        )
      }
    })
  })

  test("a page size that is not an integer is rejected", async () => {
    await expect(countNodes({ take: 2 }, "posts_by_float(take: 1.5)")).rejects.toThrow(
      "take must be a positive integer.",
    )
  })

  describe("options of the paginator", () => {
    test("default to 10 rows, or to maxTake if it is smaller", async () => {
      expect(await countNodes({}, "posts")).toBe(10)
      expect(await countNodes({ maxTake: 11 }, "posts")).toBe(10)
      expect(await countNodes({ maxTake: 3 }, "posts")).toBe(3)
    })

    test("must be positive integers", () => {
      for (const size of [0, -1, 1.5, Number.NaN, Infinity]) {
        expect(() => createResolvers({ take: size })).toThrow("take must be a positive integer.")
        expect(() => createResolvers({ maxTake: size })).toThrow(
          "maxTake must be a positive integer.",
        )
      }
    })

    test("cannot have take above maxTake", () => {
      expect(() => createResolvers({ take: 4, maxTake: 3 })).toThrow("take must not exceed 3.")
    })
  })
}
