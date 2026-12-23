import type { GraphQLResolveInfo } from "graphql"
import { buildSchema, graphql } from "graphql"

import { resolveUsers, runWithUser } from "./resolvers.ts"

const result = await runWithUser("Alice", () =>
  graphql({
    schema: buildSchema(`
      type Query { users: [User!]! }
      type User { id: Int!, name: String! }
    `),
    source: "{ users { id name } }",
    rootValue: {
      users: (_args: unknown, context: unknown, info: GraphQLResolveInfo) =>
        resolveUsers(context, info),
    },
  }),
)
console.log(JSON.stringify(result))
