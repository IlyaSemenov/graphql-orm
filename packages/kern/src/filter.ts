import type {
  FilterModifier as _FilterModifier,
  FilterModifiers as _FilterModifiers,
  FilterQueryOptions as _FilterQueryOptions,
  FilterValue,
} from "graphql-orm"
import { filterQuery as _filterQuery } from "graphql-orm"
import type { AnySelectQuery } from "kern-orm"

import type { KernOrmTypes } from "./orm/orm"
import { orm } from "./orm/orm"

export type { FilterValue }

/** Options of `filterQuery`: the named filters in `modifiers`, the `context` that they receive, and the accepted columns in `fields`. */
export type FilterQueryOptions<Context = undefined> = _FilterQueryOptions<KernOrmTypes, Context>

/**
 * A named filter of `filterQuery`: receives the query, the value that the client passed, and the `context` of the options, and returns the filtered query.
 * A named filter of `r.table` receives the context of the graph instead, which holds the GraphQL context in its `context` property.
 */
export type FilterModifier<Context = undefined> = _FilterModifier<KernOrmTypes, Context>
/** Named filters of `filterQuery` by the keys that clients use in a filter. */
export type FilterModifiers<Context = undefined> = _FilterModifiers<KernOrmTypes, Context>

/** Applies a GraphQL filter to a query; it accepts every column of the table unless `fields` of the options lists the accepted ones. */
export function filterQuery<Q extends AnySelectQuery, Context = undefined>(
  query: Q,
  filter: FilterValue,
  options?: FilterQueryOptions<Context>,
): Q {
  return _filterQuery(orm, query, filter, options) as Q
}
