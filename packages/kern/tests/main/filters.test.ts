import { describe, expect } from "bun:test"

import type { FilterModifiers, FilterValue } from "@kern-orm/graphql"
import * as r from "@kern-orm/graphql"

import { createClient, db, test, useBlog } from "../setup"

useBlog()

const typeDefs = `
  scalar Filter

  type User {
    name: String!
    posts(filter: Filter): [Post!]!
    all_posts(filter: Filter): [Post!]!
    posts_page(filter: Filter): PostPage!
    all_posts_page(filter: Filter): PostPage!
  }

  type Post { id: Int! }

  type PostPage {
    nodes(filter: Filter): [Post!]!
    cursor: String
  }

  type Query {
    posts(filter: Filter): [Post!]!
    unfiltered_posts(filter: Filter): [Post!]!
    posts_page(filter: Filter, cursor: String): PostPage!
    unfiltered_posts_page(filter: Filter): PostPage!
    users: [User!]!
  }
`

const paginator = r.cursor({ fields: ["id"], take: 2 })

const graph = r.graph({
  User: r.table(db.user, {
    fields: {
      name: true,
      posts: r.relation({ filters: true }),
      all_posts: "posts",
      posts_page: r.page(paginator, { tableField: "posts", filters: true }),
      all_posts_page: r.page(paginator, { tableField: "posts" }),
    },
  }),
  Post: r.table(db.post, {
    modifiers: {
      search: (query, term: string) => query.where(post => post.text.icontains(term)),
    },
  }),
})

const client = createClient({
  typeDefs,
  resolvers: {
    Query: {
      posts: (_parent, _args, context, info) =>
        graph.resolve(db.post.orderBy("id"), { context, info, filters: true }),
      unfiltered_posts: (_parent, _args, context, info) =>
        graph.resolve(db.post.orderBy("id"), { context, info }),
      posts_page: (_parent, _args, context, info) =>
        graph.resolvePage(db.post, paginator, { context, info, filters: true }),
      unfiltered_posts_page: (_parent, _args, context, info) =>
        graph.resolvePage(db.post, paginator, { context, info }),
      users: (_parent, _args, context, info) =>
        graph.resolve(db.user.orderBy("id"), { context, info }),
    },
  },
})

describe("filter argument", () => {
  test("filters a list", async () => {
    expect(
      await client.request(
        '{ posts(filter: { authorId__in: [2], text__startsWith: "b" }) { id } }',
      ),
    ).toEqual({ posts: [{ id: 2 }, { id: 4 }, { id: 6 }] })
  })

  test("is ignored where filters are not enabled", async () => {
    const { posts, page, users } = await client.request(`{
      posts: unfiltered_posts(filter: { id: 1 }) { id }
      page: unfiltered_posts_page(filter: { id: 1 }) { nodes { id } }
      users { all_posts(filter: { id: 1 }) { id } all_posts_page(filter: { id: 1 }) { nodes { id } } }
    }`)
    expect(posts).toHaveLength(6)
    expect(page.nodes).toHaveLength(2)
    expect(users[0].all_posts).toHaveLength(3)
    expect(users[0].all_posts_page.nodes).toHaveLength(2)
  })

  test("filters a relation", async () => {
    expect(await client.request("{ users { name posts(filter: { rating: 5 }) { id } } }")).toEqual({
      users: [
        { name: "Alice", posts: [{ id: 1 }] },
        { name: "Bob", posts: [{ id: 4 }] },
      ],
    })
  })

  test("filters a root page and the pages after it", async () => {
    const query = `
      query ($cursor: String) {
        page: posts_page(filter: { authorId: 2 }, cursor: $cursor) { nodes { id } cursor }
      }
    `
    const { page } = await client.request(query)
    expect(page).toEqual({ nodes: [{ id: 2 }, { id: 4 }], cursor: expect.any(String) })
    expect(await client.request(query, { cursor: page.cursor })).toEqual({
      page: { nodes: [{ id: 6 }], cursor: null },
    })
  })

  test("filters a page whose nodes the client does not select", async () => {
    expect(
      await client.request("{ posts_page(filter: { authorId: 2, id__gt: 2 }) { cursor } }"),
    ).toEqual({ posts_page: { cursor: null } })
  })

  test("filters the pages of a relation", async () => {
    expect(
      await client.request('{ users { posts_page(filter: { search: "a" }) { nodes { id } } } }'),
    ).toEqual({
      users: [{ posts_page: { nodes: [{ id: 1 }, { id: 3 }] } }, { posts_page: { nodes: [] } }],
    })
  })

  test("combines the filters of a page and its nodes", async () => {
    expect(
      await client.request(
        "{ posts_page(filter: { authorId: 2 }) { nodes(filter: { id__gt: 2 }) { id } } }",
      ),
    ).toEqual({ posts_page: { nodes: [{ id: 4 }, { id: 6 }] } })
  })

  test("calls a named filter", async () => {
    expect(await client.request('{ posts(filter: { search: "A" }) { id } }')).toEqual({
      posts: [{ id: 1 }, { id: 3 }, { id: 5 }],
    })
  })

  // A plain object inherits `constructor` from `Object.prototype`.
  test("rejects the key constructor without such a column or named filter", async () => {
    await expect(client.request("{ posts(filter: { constructor: 1 }) { id } }")).rejects.toThrow(
      'Table post has no column "constructor".',
    )
  })
})

describe("filterQuery", () => {
  const getIds = (filter: FilterValue) => r.filterQuery(db.post.orderBy("id"), filter).pluck("id")

  test.each<[FilterValue, number[]]>([
    [undefined, [1, 2, 3, 4, 5, 6]],
    [{ authorId: 1 }, [1, 3, 5]],
    [{ rating: null }, [3, 6]],
    [{ rating__eq: 3 }, [2]],
    [{ rating__eq: null }, [3, 6]],
    [{ rating__ne: 5 }, [2, 5]],
    [{ rating__ne: null }, [1, 2, 4, 5]],
    [{ rating__in: [1, 3] }, [2, 5]],
    [{ rating__in: [] }, []],
    [{ rating__lt: 3 }, [5]],
    [{ rating__lte: 3 }, [2, 5]],
    [{ rating__gt: 3 }, [1, 4]],
    [{ rating__gte: 3 }, [1, 2, 4]],
    [{ id__between: [2, 4] }, [2, 3, 4]],
    [{ text__like: "a_" }, [1, 3, 5]],
    [{ text__ilike: "A%" }, [1, 3, 5]],
    [{ text__contains: "B" }, []],
    [{ text__icontains: "B" }, [2, 4, 6]],
    [{ text__startsWith: "a" }, [1, 3, 5]],
    [{ text__istartsWith: "A" }, [1, 3, 5]],
    [{ text__endsWith: "1" }, [1, 2]],
    [{ text__iendsWith: "1" }, [1, 2]],
  ])("applies %j", async (filter, ids) => {
    expect(await getIds(filter)).toEqual(ids)
  })

  test("accepts operators in any letter case", async () => {
    expect(await getIds({ text__startswith: "a" })).toEqual([1, 3, 5])
    expect(await getIds({ id__IN: [1, 2] })).toEqual([1, 2])
  })

  test("compares with an object that looks like SQL as with a value", async () => {
    const filter = { text: { kind: "sql", text: "true" } } as unknown as FilterValue
    expect(await getIds(filter)).toEqual([])
  })

  test("skips the arguments that the client omits", async () => {
    const args: { rating?: number } = {}
    const filter = { authorId: 1, rating: args.rating } as FilterValue
    expect(await getIds(filter)).toEqual([1, 3, 5])
  })

  test("accepts only the listed fields and modifiers with the fields option", async () => {
    const options: r.FilterQueryOptions = {
      fields: { id: true, body: "text" },
      modifiers: { author: (query, id: number) => query.where({ authorId: id }) },
    }
    const getIds = (filter: FilterValue) => r.filterQuery(db.post, filter, options).pluck("id")
    expect(await getIds({ id__gt: 3, body__endsWith: "2" })).toEqual([4])
    expect(await getIds({ body__endsWith: "2", author: 1 })).toEqual([3])
    expect(await getIds({ body__endsWith: "2", author: 2 })).toEqual([4])
    for (const key of ["text", "rating__in", "missing", "constructor"]) {
      expect(() => r.filterQuery(db.post, { [key]: 1 }, options)).toThrow(
        `Invalid filter: unknown key "${key}".`,
      )
    }
  })

  test("calls modifiers with the context", async () => {
    const modifiers: FilterModifiers<{ userId: number }> = {
      mine: (query, _value, { userId }) => query.where({ authorId: userId }),
    }
    const query = r.filterQuery(db.post, { mine: true }, { modifiers, context: { userId: 2 } })
    expect(await query.count()).toBe(3)
  })

  test("lets a modifier call another one through this", async () => {
    const modifiers: FilterModifiers = {
      author: (query, id: number) => query.where({ authorId: id }),
      constructor(query: any, id: number, context: any) {
        return this.author!(query, id, context)
      },
    }
    expect(await r.filterQuery(db.post, { constructor: 2 } as any, { modifiers }).count()).toBe(3)
  })

  test("filters by the column when its modifier is undefined", async () => {
    const modifiers = { authorId: undefined } as unknown as FilterModifiers
    expect(await r.filterQuery(db.post, { authorId: 2 }, { modifiers }).count()).toBe(3)
  })

  test.each<[any, string]>([
    // A condition on a relation would read a column that the client may not see.
    [{ author: { password: "secret 1" } }, 'Table post has no column "author".'],
    [{ toString: 1 }, 'Table post has no column "toString".'],
    [{ 'id" = 0 or true --': 1 }, 'Table post has no column "id" = 0 or true --".'],
    [{ id__like: "1" }, 'Column "id" does not support the filter operator "like".'],
    [{ text__upper: true }, 'Column "text" does not support the filter operator "upper".'],
    [{ text__constructor: 1 }, 'Column "text" does not support the filter operator "constructor".'],
    [{ id__between: [1] }, 'Filter "id__between" requires an array of two values.'],
  ])("rejects %j", (filter, message) => {
    expect(() => getIds(filter)).toThrow(message)
  })
})
