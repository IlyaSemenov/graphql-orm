import { expect, test } from "bun:test"

import type { GraphQLResolveInfo } from "graphql"
import { buildSchema, graphql } from "graphql"

/** Arguments and response keys that the ORM receives for a page’s nodes. */
export interface NodeSelection {
  args: Record<string, unknown>
  fields: string[]
}

/** Exercise the selection seen by the row modifier as well as the response produced by GraphQL. */
export function testGraphQLSelections(
  resolvePage: (info: GraphQLResolveInfo, selections: NodeSelection[]) => unknown,
) {
  const schema = buildSchema(`
    type Query { users: UserPage! }
    type UserPage { nodes(limit: Int = 3): [User!]!, cursor: ID }
    type User { id: Int!, name: String! }
  `)

  async function execute(source: string, variableValues?: Record<string, unknown>) {
    const selections: NodeSelection[] = []
    const result = await graphql({
      schema,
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
}
