import type { TableResolver } from "graphql-orm"
import type { AnySelectQuery } from "kern-orm"

import type { KernOrmTypes } from "../orm/orm"

import { createGraphResolver } from "./graph"
import type { KernTableResolverOptions } from "./table"
import { defineTableResolver } from "./table"

/** The `defineTableResolver` and `createGraphResolver` functions bound to the GraphQL context type `Context`. */
// These are properties rather than methods, so that linters accept destructuring them.
export interface KernContextFunctions<Context> {
  /** Creates a resolver that maps GraphQL fields to the table of a query, such as `db.post`. */
  // Its remaining type parameters need a signature of their own to stay inferred.
  readonly defineTableResolver: <Q extends AnySelectQuery, Field extends string = string>(
    table: Q,
    options?: KernTableResolverOptions<Q, Context, Field>,
  ) => TableResolver<KernOrmTypes, Context>
  /** Creates a graph that resolves the GraphQL types of `types` with their table resolvers. */
  readonly createGraphResolver: typeof createGraphResolver<Context>
}

/**
 * Returns `defineTableResolver` and `createGraphResolver` bound to the GraphQL context type `Context` for use across modules.
 * Unlike `r.defineTableResolver<Context>`, the returned `defineTableResolver` still infers the types of the table from its query.
 */
// See contributing/decisions/resolving/context-binding.md for the alternatives.
export function withContext<Context>(): KernContextFunctions<Context> {
  return { defineTableResolver, createGraphResolver }
}
