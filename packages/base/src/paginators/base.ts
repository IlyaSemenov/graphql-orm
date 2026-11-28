import type { OrmTypes } from "../orm/orm"
import type { GraphResolveContext, GraphResolver } from "../resolvers/graph"

export interface Paginator<Orm extends OrmTypes, Context> {
  /** GraphQL path, for example: `["nodes"]` */
  readonly path: string[]
  paginate(query: Orm["Query"], context: PaginateContext<Orm, Context>): Orm["QueryTransform"]
}

export interface PaginateContext<
  Orm extends OrmTypes,
  Context,
> extends GraphResolveContext<Context> {
  graph: GraphResolver<Orm, Context>
}

export type GetPageFn = (nodes: any[]) => any
