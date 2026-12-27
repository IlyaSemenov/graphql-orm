import { describe, expect, test } from "bun:test"

import gql from "graphql-tag"
import { Model } from "objection"
import * as r from "objection-graphql-resolver"

import type { Resolvers } from "../setup"
import { recordQueries, setup } from "../setup"

class UserModel extends Model {
  static tableName = "user"

  declare id?: number
  declare name?: string
}

const schema = gql`
  type User {
    name: String!
  }

  type UserPage {
    nodes: [User!]!
  }

  type Query {
    users: [User!]!
    users_page: UserPage
  }
`

const graph = r.graph({ User: r.model(UserModel) })

type PageQuery = ReturnType<typeof graph.resolvePage>

/** What the resolver does with the page query before returning it. */
let handlePage: (page: PageQuery) => unknown

const resolvers: Resolvers = {
  Query: {
    users(_parent, _args, context, info) {
      return graph.resolve(UserModel.query().orderBy("id"), { context, info })
    },
    users_page(_parent, _args, context, info) {
      return handlePage(
        graph.resolvePage(UserModel.query(), r.cursor({ fields: ["id"] }), { context, info }),
      )
    },
  },
}

const { client, knex } = await setup({ typeDefs: schema, resolvers })

await knex.schema.createTable("user", table => {
  table.increments("id").notNullable().primary()
  table.string("name").notNullable()
})

await UserModel.query().insertGraph([{ name: "Alice" }, { name: "Bob" }])

const allUsers = [{ name: "Alice" }, { name: "Bob" }]

/** Requests a page from a resolver that handles its query with the callback; returns the page and the number of SQL queries. */
async function requestPage(handle: typeof handlePage) {
  handlePage = handle
  let page: any
  const queries = await recordQueries(knex, async () => {
    const response = await client.request<any>(gql`
      {
        users_page {
          nodes {
            name
          }
        }
      }
    `)
    page = response.users_page
  })
  return { page, queryCount: queries.length }
}

// Apollo Server and GraphQL.js both call `then` of the value that a resolver returns.
describe("a resolver that returns the query without await", () => {
  test("runs a list query once", async () => {
    let users: unknown
    const queries = await recordQueries(knex, async () => {
      users = await client.request(gql`
        {
          users {
            name
          }
        }
      `)
    })
    expect(users).toEqual({ users: allUsers })
    expect(queries).toHaveLength(1)
  })

  test("runs a page query once", async () => {
    expect(await requestPage(page => page)).toEqual({ page: { nodes: allUsers }, queryCount: 1 })
  })
})

describe("a page query", () => {
  test("can be changed before it runs", async () => {
    expect(await requestPage(page => page.where("name", "Bob"))).toEqual({
      page: { nodes: [{ name: "Bob" }] },
      queryCount: 1,
    })
  })

  test("runs again with the changes made after its first run", async () => {
    expect(
      await requestPage(async page => {
        await page
        return await page.where("name", "Bob")
      }),
    ).toEqual({ page: { nodes: [{ name: "Bob" }] }, queryCount: 2 })
  })

  test("runs separately with an explicit execute", async () => {
    let runningPage: any
    expect(
      await requestPage(async page => {
        // Call `then` first, so that the query is already running.
        const running = page.then(value => value)
        const executed = page.where("name", "Bob").execute()
        runningPage = await running
        return await executed
      }),
    ).toEqual({ page: { nodes: [{ name: "Bob" }] }, queryCount: 2 })
    expect(runningPage.nodes.map((user: any) => user.name)).toEqual(["Alice", "Bob"])
  })

  test("runs separately from its clone", async () => {
    expect(
      await requestPage(async page => {
        const [, clonedPage] = await Promise.all([page, page.clone().where("name", "Bob")])
        return clonedPage
      }),
    ).toEqual({ page: { nodes: [{ name: "Bob" }] }, queryCount: 2 })
  })

  test("does not run when the resolver discards it", async () => {
    expect(await requestPage(() => null)).toEqual({ page: null, queryCount: 0 })
  })

  test("passes an error of one run to every reader", async () => {
    let caught: unknown
    const queries = await recordQueries(knex, async () => {
      await expect(
        requestPage(async page => {
          const failing = page.where("missing_column", 1)
          const [result] = await Promise.allSettled([
            failing,
            failing.catch(error => {
              caught = error
            }),
          ])
          if (result.status === "rejected") {
            throw result.reason
          }
        }),
      ).rejects.toThrow("missing_column")
    })
    expect(caught).toBeInstanceOf(Error)
    expect(queries).toHaveLength(1)
  })
})
