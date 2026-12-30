// Shared tests of fields selected several times with different arguments.

import { describe, expect, test } from "bun:test"

import type { GraphQLObjectType, GraphQLResolveInfo } from "graphql"
import { buildSchema, defaultFieldResolver, graphql } from "graphql"

const schema = buildSchema(`
  scalar Filter

  type User {
    id: Int!
    name: String!
    # the greeting that starts with the word, made by a transform
    greeting(word: String!): String!
    # the name in upper case, made by a transform
    loud_name: String!
    # the loud name that the transform finds in the object, followed by the sign
    signed_name(sign: String!): String!
    # an object that a transform creates from the arguments
    options(size: Int!): Options!
    # the name, which the resolver of the application combines with the size
    avatar(size: Int!): String!
    # the same with the name in upper case if it is loud, made by a transform
    styled_avatar(size: Int!, loud: Boolean!): String!
    # the name computed in SQL, which does not depend on the argument
    upper_name(note: String): String!
    # the number of posts computed in SQL from the argument
    posts_count(min_id: Int): Int!
    # the posts ordered by ID
    posts(filter: Filter, newest_first: Boolean): [Post!]!
    # the posts, selected by a function that calls the resolver of a relation with filters
    wrapped_posts(filter: Filter, note: String): [Post!]!
    # copies of the posts ordered by ID, with the label before their texts, made by a transform
    labeled_posts(label: String): [Post!]!
    # pages of two posts ordered by ID, with a title from the size and the argument, made by a transform
    posts_page(filter: Filter, cursor: String, take: Int): PostPage!
    # the length of the loaded posts, read by a transform
    loaded_posts_count: Int!
    # the length of the loaded posts, read by the resolver of the application
    resolved_posts_count: Int!
  }

  type Options {
    size: Int!
  }

  type Post {
    id: Int!
    text: String!
    author(filter: Filter): User
  }

  type PostPage {
    nodes: [Post!]!
    cursor: String
    title: String!
  }

  type Query {
    user(id: Int!): User
    users: [User!]!
  }
`)

const { avatar, styled_avatar, posts, resolved_posts_count } = (
  schema.getType("User") as GraphQLObjectType
).getFields()
avatar!.resolve = (user: { avatar: string }, { size }) => `${user.avatar}@${size}`
styled_avatar!.resolve = (user: { styled_avatar: string }, { size }) =>
  `${user.styled_avatar}@${size}`
// Changes the arguments, as directives that transform them do.
posts!.resolve = (user, args, context, info) =>
  defaultFieldResolver(user, { ...args, resolved: true }, context, info)
resolved_posts_count!.resolve = (user: { posts: unknown[] }) => user.posts.length

/** The value of the `options` field, which keeps the size in a private field. */
export class Options {
  readonly #size: number

  constructor({ size }: { size?: unknown }) {
    this.#size = Number(size)
  }

  get size() {
    return this.#size
  }
}

/** A graph under test. */
export interface RepeatedFieldsOptions {
  /** Whether the transforms of an object start together with its loaded values, rather than one after another. */
  runsTransformsConcurrently: boolean
  /** Resolvers of the root fields, which load users ordered by ID. */
  resolvers: UserResolvers
}

interface UserResolvers {
  user(id: number, info: GraphQLResolveInfo): unknown
  users(info: GraphQLResolveInfo): unknown
}

/**
 * Tests a graph with the schema above.
 * The users are Alice and Bob; the posts 1, 3, 5 of Alice are a1, a2, a3, and the posts 2, 4, 6 of Bob are b1, b2, b3.
 */
export function testRepeatedFields({
  resolvers,
  runsTransformsConcurrently,
}: RepeatedFieldsOptions) {
  async function request(source: string, variableValues?: Record<string, unknown>): Promise<any> {
    const { data, errors } = await graphql({
      schema,
      source,
      variableValues,
      rootValue: {
        user: ({ id }: { id: number }, _context: unknown, info: GraphQLResolveInfo) =>
          resolvers.user(id, info),
        users: (_args: unknown, _context: unknown, info: GraphQLResolveInfo) =>
          resolvers.users(info),
      },
    })
    if (errors) {
      throw errors[0]!
    }
    return JSON.parse(JSON.stringify(data))
  }

  describe("relation", () => {
    test("to many", async () => {
      expect(
        await request(`{
          users {
            posts { id }
            a: posts(filter: { id__in: [1, 2] }) { id }
            b: posts(filter: { id__in: [3, 4] }) { text }
            c: posts(newest_first: true) { id }
          }
        }`),
      ).toEqual({
        users: [
          {
            posts: [{ id: 1 }, { id: 3 }, { id: 5 }],
            a: [{ id: 1 }],
            b: [{ text: "a2" }],
            c: [{ id: 5 }, { id: 3 }, { id: 1 }],
          },
          {
            posts: [{ id: 2 }, { id: 4 }, { id: 6 }],
            a: [{ id: 2 }],
            b: [{ text: "b2" }],
            c: [{ id: 6 }, { id: 4 }, { id: 2 }],
          },
        ],
      })
    })

    test("to one", async () => {
      expect(
        await request(`{
          user(id: 1) {
            posts(filter: { id: 1 }) {
              a: author(filter: { id: 1 }) { name }
              b: author(filter: { id: 2 }) { name }
            }
          }
        }`),
      ).toEqual({ user: { posts: [{ a: { name: "Alice" }, b: null }] } })
    })

    test("at several levels", async () => {
      expect(
        await request(`{
          user(id: 1) {
            a: posts(filter: { id: 1 }) {
              x: author(filter: { id: 1 }) {
                a: posts(filter: { id: 3 }) { id }
                b: posts(filter: { id: 5 }) { id }
              }
              y: author(filter: { id: 2 }) { id }
            }
            b: posts(filter: { id: 3 }) {
              x: author { a: posts(filter: { id: 5 }) { id } }
            }
          }
        }`),
      ).toEqual({
        user: {
          a: [{ x: { a: [{ id: 3 }], b: [{ id: 5 }] }, y: null }],
          b: [{ x: { a: [{ id: 5 }] } }],
        },
      })
    })

    test("under one response name in several aliases of a parent", async () => {
      expect(
        await request(`{
          user(id: 1) {
            a: posts(filter: { id: 1 }) { author(filter: { id: 1 }) { id } }
            b: posts(filter: { id: 1 }) { author(filter: { id: 2 }) { id } }
          }
        }`),
      ).toEqual({ user: { a: [{ author: { id: 1 } }], b: [{ author: null }] } })
    })

    test("along with selections that have the same arguments", async () => {
      expect(
        await request(`{
          user(id: 1) {
            a: posts(filter: { id: 1 }) { id }
            b: posts(filter: { id: 3 }) { id }
            c: posts(filter: { id: 1 }) { text }
          }
        }`),
      ).toEqual({ user: { a: [{ id: 1 }], b: [{ id: 3 }], c: [{ text: "a1" }] } })
    })

    test("in fragments, with variables and directives", async () => {
      expect(
        await request(
          `
            query ($filter: Filter, $flag: Boolean!) {
              users {
                ...UserPosts
                ... on User {
                  a: posts(filter: { id: 1 }) { text author { ...UserPosts } }
                  c: posts(filter: { id: 5 }) { id }
                  d: posts(filter: { id: 6 }) @skip(if: $flag) { id }
                }
              }
            }
            fragment UserPosts on User {
              a: posts(filter: { id: 1 }) { id }
              b: posts(filter: $filter) { id }
            }
          `,
          { filter: { id: 3 }, flag: true },
        ),
      ).toEqual({
        users: [
          {
            a: [{ id: 1, text: "a1", author: { a: [{ id: 1 }], b: [{ id: 3 }] } }],
            b: [{ id: 3 }],
            c: [{ id: 5 }],
          },
          { a: [], b: [], c: [] },
        ],
      })
    })
  })

  test("page", async () => {
    const { user } = await request(`{
      user(id: 1) {
        a: posts_page { nodes { id } cursor title }
        b: posts_page(take: 1) { items: nodes { id author { name } } title }
        c: posts_page(filter: { id: 5 }) { nodes { text } cursor }
      }
    }`)
    expect(user).toEqual({
      a: { nodes: [{ id: 1 }, { id: 3 }], cursor: expect.any(String), title: "2 of default" },
      b: { items: [{ id: 1, author: { name: "Alice" } }], title: "1 of 1" },
      c: { nodes: [{ text: "a3" }], cursor: null },
    })
    expect(
      await request(
        `query ($cursor: String) {
          user(id: 1) {
            page1: posts_page { nodes { id } }
            page2: posts_page(cursor: $cursor) { nodes { id } cursor }
          }
        }`,
        { cursor: user.a.cursor },
      ),
    ).toEqual({
      user: {
        page1: { nodes: [{ id: 1 }, { id: 3 }] },
        page2: { nodes: [{ id: 5 }], cursor: null },
      },
    })
  })

  describe("transform", () => {
    test("of a field receives the loaded value for each selection", async () => {
      expect(
        await request(
          `{ users { name a: greeting(word: "Hello") b: greeting(word: "Bye") c: greeting(word: "Bye") } }`,
        ),
      ).toEqual({
        users: ["Alice", "Bob"].map(name => ({
          name,
          a: `Hello, ${name}`,
          b: `Bye, ${name}`,
          c: `Bye, ${name}`,
        })),
      })
    })

    test("of a field reads another field with a transform", async () => {
      const name = runsTransformsConcurrently ? "Alice" : "ALICE"
      expect(
        await request(
          `{ user(id: 1) { loud_name a: signed_name(sign: "!") b: signed_name(sign: "?") } }`,
        ),
      ).toEqual({ user: { loud_name: "ALICE", a: `${name}!`, b: `${name}?` } })
    })

    test("of a field creates an object for each selection", async () => {
      expect(
        await request(
          "{ user(id: 1) { a: options(size: 1) { size } b: options(size: 2) { size } } }",
        ),
      ).toEqual({ user: { a: { size: 1 }, b: { size: 2 } } })
    })

    test("of a relation keeps the repeated fields of the objects that it copies", async () => {
      expect(
        await request(`{
          user(id: 2) {
            a: labeled_posts(label: "A") {
              text
              author(filter: { id: 1 }) { name }
              writer: author(filter: { id: 2 }) { name }
            }
            b: labeled_posts(label: "B") { text }
          }
        }`),
      ).toEqual({
        user: {
          a: ["A b1", "A b2", "A b3"].map(text => ({
            text,
            author: null,
            writer: { name: "Bob" },
          })),
          b: [{ text: "B b1" }, { text: "B b2" }, { text: "B b3" }],
        },
      })
    })

    test("of another field cannot read a repeated relation, whatever the order", async () => {
      const selection1 = "a: posts(filter: { id: 1 }) { id }"
      expect(await request(`{ user(id: 1) { ${selection1} loaded_posts_count } }`)).toEqual({
        user: { a: [{ id: 1 }], loaded_posts_count: 1 },
      })
      const selection2 = "b: posts(filter: { id: 3 }) { id }"
      for (const selections of [
        ["loaded_posts_count", selection1, selection2],
        [selection1, selection2, "loaded_posts_count"],
      ]) {
        await expect(request(`{ user(id: 1) { ${selections.join(" ")} } }`)).rejects.toThrow(
          'Field "posts" has no single value',
        )
      }
    })
  })

  describe("field selected by a function", () => {
    test("that does not read the arguments", async () => {
      expect(
        await request(`{ user(id: 1) { a: upper_name(note: "a") b: upper_name(note: "b") } }`),
      ).toEqual({ user: { a: "ALICE", b: "ALICE" } })
    })

    test("that calls the resolver of a relation with the same filters", async () => {
      const { user } = await request(`{
        user(id: 1) {
          a: wrapped_posts(note: "a") { id }
          b: wrapped_posts(note: "b") { text }
        }
      }`)
      expect(user.a).toHaveLength(3)
      expect(user.a).toContainEqual({ id: 1 })
      expect(user.b).toContainEqual({ text: "a1" })

      expect(
        await request(`{
          user(id: 1) {
            a: wrapped_posts(filter: { id: 1 }, note: "a") { id }
            b: wrapped_posts(filter: { id: 1 }, note: "b") { text }
          }
        }`),
      ).toEqual({ user: { a: [{ id: 1 }], b: [{ text: "a1" }] } })
    })

    test("rejects reading an argument that differs", async () => {
      expect(await request("{ user(id: 1) { a: posts_count(min_id: 3) } }")).toEqual({
        user: { a: 2 },
      })
      await expect(
        request("{ user(id: 1) { a: posts_count(min_id: 3) b: posts_count(min_id: 5) } }"),
      ).rejects.toThrow(
        "Selecting User.posts_count several times with different arguments is not supported",
      )
      await expect(
        request(`{
          user(id: 1) {
            a: wrapped_posts(filter: { id: 1 }) { id }
            b: wrapped_posts { id }
          }
        }`),
      ).rejects.toThrow(
        "Selecting User.wrapped_posts several times with different arguments is not supported",
      )
    })
  })

  describe("resolver of the application", () => {
    test("combines a value that all selections share with their arguments", async () => {
      expect(
        await request(`{
          user(id: 1) {
            a: avatar(size: 1)
            b: avatar(size: 2)
            c: styled_avatar(size: 1, loud: true)
            d: styled_avatar(size: 2, loud: true)
          }
        }`),
      ).toEqual({ user: { a: "Alice@1", b: "Alice@2", c: "ALICE@1", d: "ALICE@2" } })
    })

    test("cannot read another relation that is repeated", async () => {
      expect(await request("{ user(id: 1) { posts { id } resolved_posts_count } }")).toEqual({
        user: { posts: [{ id: 1 }, { id: 3 }, { id: 5 }], resolved_posts_count: 3 },
      })
      await expect(
        request(
          "{ user(id: 1) { posts { id } b: posts(newest_first: true) { id } resolved_posts_count } }",
        ),
      ).rejects.toThrow('Field "posts" has no single value')
    })
  })
}
