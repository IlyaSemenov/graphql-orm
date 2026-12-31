import type { OrmTypes } from "../orm/orm"
import type { CallbackGraph, GraphResolveContext } from "../resolvers/graph"

/** A paginator that splits a query into pages, such as the one that `cursor()` returns. */
export interface Paginator<Orm extends OrmTypes, Context> {
  /** GraphQL path, for example: `["nodes"]` */
  readonly path: string[]
  paginate(query: Orm["Query"], context: PaginateContext<Orm, Context>): Orm["QueryTransform"]
}

/** The pagination context, with the selection of the page in `tree`. */
export interface PaginateContext<
  Orm extends OrmTypes,
  Context,
> extends GraphResolveContext<Context> {
  graph: CallbackGraph<Orm, Context>
}

export type GetPageFn = (nodes: any[]) => any
