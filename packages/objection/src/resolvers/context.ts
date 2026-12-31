import { createGraphResolver } from "./graph"
import { defineModelResolver } from "./model"

/** The `defineModelResolver` and `createGraphResolver` functions bound to the GraphQL context type `Context`. */
// These are properties rather than methods, so that linters accept destructuring them.
export interface ObjectionContextFunctions<Context> {
  /** Creates a resolver that maps GraphQL fields to an Objection.js model. */
  readonly defineModelResolver: typeof defineModelResolver<Context>
  /** Creates a graph that resolves the GraphQL types of `types` with their model resolvers. */
  readonly createGraphResolver: typeof createGraphResolver<Context>
}

/** Returns `defineModelResolver` and `createGraphResolver` bound to the GraphQL context type `Context` for use across modules. */
// See contributing/decisions/resolving/context-binding.md for the alternatives.
export function withContext<Context>(): ObjectionContextFunctions<Context> {
  return { defineModelResolver, createGraphResolver }
}
