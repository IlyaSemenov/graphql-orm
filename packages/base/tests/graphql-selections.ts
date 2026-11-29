import { expect, test } from "bun:test"

import type { GraphQLResolveInfo } from "graphql"
import { buildSchema, graphql } from "graphql"

/** Arguments and response keys that the ORM receives for a page’s nodes. */
export interface NodeSelection {
  args: Record<string, unknown>
  fields: string[]
}

/** Tests for the selection received by the row modifier and the response returned by GraphQL. */
export function testGraphQLSelections(
  resolvePage: (info: GraphQLResolveInfo, selections: NodeSelection[]) => unknown,
) {
  function createSchema(nodeArguments: string) {
    return buildSchema(`
      type Query { users: UserPage! }
      type UserPage { nodes(${nodeArguments}): [User!]!, cursor: ID }
      type User { id: Int!, name: String! }
    `)
  }
  const schema = createSchema("limit: Int = 3")

  async function execute(
    source: string,
    variableValues?: Record<string, unknown>,
    querySchema = schema,
  ) {
    const selections: NodeSelection[] = []
    const result = await graphql({
      schema: querySchema,
      source,
      variableValues,
      rootValue: {
        users: (_args: unknown, _context: unknown, info: GraphQLResolveInfo) =>
          resolvePage(info, selections),
      },
    })
    return { result, selections }
  }

  test("passes nested variable arguments and expands aliased fields in fragments", async () => {
    expect(
      await execute(
        `
      query ($limit: Int!) { users { nodes(limit: $limit) { ...UserFields } } }
      fragment UserFields on User { label: name }
    `,
        { limit: 1 },
      ),
    ).toEqual({
      result: { data: { users: { nodes: [{ label: "Alice" }] } } },
      selections: [{ args: { limit: 1 }, fields: ["label"] }],
    })
  })

  test("merges repeated root fields and overlapping fragments by response name", async () => {
    const source = `
      query {
        page: users { nodes { ...UserId } }
        page: users { nodes { ... on User { ...UserId label: name } } }
      }
      fragment UserId on User { id }
    `
    expect(await execute(source)).toEqual({
      result: { data: { page: { nodes: [{ id: 1, label: "Alice" }] } } },
      selections: [{ args: { limit: 3 }, fields: ["id", "label"] }],
    })
  })

  test("accepts response names inherited from Object.prototype", async () => {
    expect(await execute("{ users { nodes { constructor: name } } }")).toEqual({
      result: { data: { users: { nodes: [{ constructor: "Alice" }] } } },
      selections: [{ args: { limit: 3 }, fields: ["constructor"] }],
    })
  })

  for (const directive of ["include", "skip"]) {
    for (const flag of [true, false]) {
      test(`@${directive}(if: $flag) with ${flag}`, async () => {
        const selected = directive === "include" ? flag : !flag
        expect(
          await execute(
            `
          query ($flag: Boolean!) { users { nodes { id name @${directive}(if: $flag) } } }
        `,
            { flag },
          ),
        ).toEqual({
          result: { data: { users: { nodes: [selected ? { id: 1, name: "Alice" } : { id: 1 }] } } },
          selections: [{ args: { limit: 3 }, fields: selected ? ["id", "name"] : ["id"] }],
        })
      })
    }
  }

  test("passes the same schema default to the row modifier on cursor-only pages", async () => {
    const withNodes = await execute("{ users { nodes { id } cursor } }")
    expect(withNodes).toEqual({
      result: { data: { users: { nodes: [{ id: 1 }], cursor: null } } },
      selections: [{ args: { limit: 3 }, fields: ["id"] }],
    })
    expect(await execute("{ users { cursor } }")).toEqual({
      result: { data: { users: { cursor: null } } },
      selections: [{ args: withNodes.selections[0]!.args, fields: [] }],
    })
  })

  test("omitted nodes keep optional defaults when the field also declares a required argument", async () => {
    const requiredSchema = createSchema("filter: String!, limit: Int = 3")
    expect(await execute("{ users { cursor } }", undefined, requiredSchema)).toEqual({
      result: { data: { users: { cursor: null } } },
      selections: [{ args: { limit: 3 }, fields: [] }],
    })
  })
}
