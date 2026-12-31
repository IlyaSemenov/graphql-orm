import type { TableResolver } from "graphql-orm"
import type { Table } from "orchid-orm"

import type { OrchidOrmTypes } from "../orm/orm"

import { createGraphResolver } from "./graph"
import type { OrchidTableResolverOptions } from "./table"
import { defineTableResolver } from "./table"

/** The `defineTableResolver` and `createGraphResolver` functions bound to the GraphQL context type `Context`. */
// These are properties rather than methods, so that linters accept destructuring them.
export interface OrchidContextFunctions<Context> {
  /** Creates a resolver that maps GraphQL fields to an Orchid table. */
  // Its remaining type parameters need a signature of their own to stay inferred.
  readonly defineTableResolver: <
    T extends Table,
    // Accepts any name for a table of the general type, like `r.table`.
    ModifierName extends string = Table extends T ? string : never,
    Fields extends Record<string, unknown> = Record<string, unknown>,
  >(
    table: T,
    options?: OrchidTableResolverOptions<T, Context, ModifierName, Fields>,
  ) => TableResolver<OrchidOrmTypes, Context>
  /** Creates a graph that resolves the GraphQL types of `types` with their table resolvers. */
  readonly createGraphResolver: typeof createGraphResolver<Context>
}

/**
 * Returns `defineTableResolver` and `createGraphResolver` bound to the GraphQL context type `Context` for use across modules.
 * Unlike `r.defineTableResolver<Context>`, the returned `defineTableResolver` still infers the table, and so checks the names in `fields`.
 */
// See contributing/decisions/resolving/context-binding.md for the alternatives.
export function withContext<Context>(): OrchidContextFunctions<Context> {
  return { defineTableResolver, createGraphResolver }
}
