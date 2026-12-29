import type { GraphQLFieldResolver } from "graphql"
import { buildSchema, graphql } from "graphql"

export interface ResolverContext {
  userId: number | null
}

export type Resolvers = Record<
  "Query" | "Mutation",
  Record<string, GraphQLFieldResolver<unknown, ResolverContext, any>>
>

/** Creates a client that runs GraphQL requests in the current async context, and so in the current test transaction. */
export function createClient({
  typeDefs,
  resolvers,
}: {
  typeDefs: string
  resolvers: Partial<Resolvers>
}) {
  const schema = buildSchema(typeDefs)
  for (const [type, fields] of Object.entries(resolvers)) {
    const definitions = schema.getType(type) as ReturnType<typeof schema.getQueryType>
    for (const [field, resolve] of Object.entries(fields)) {
      definitions!.getFields()[field]!.resolve = resolve
    }
  }
  return {
    /** Returns the data of a response, or throws its first error. */
    async request<T = any>(
      source: string,
      variableValues?: Record<string, unknown>,
      contextValue: ResolverContext = { userId: null },
    ): Promise<T> {
      const { data, errors } = await graphql({ schema, source, variableValues, contextValue })
      if (errors) {
        throw errors[0]!
      }
      // The data of GraphQL.js has no prototype, unlike the expected objects of tests.
      return JSON.parse(JSON.stringify(data)) as T
    },
  }
}
