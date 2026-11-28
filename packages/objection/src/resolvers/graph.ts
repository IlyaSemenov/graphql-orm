import type {
  GraphResolveOptions,
  GraphResolverOptions,
  Paginator,
  TableResolver,
} from "graphql-orm"
import { GraphResolver } from "graphql-orm"
import type { AnyQueryBuilder, Model, QueryBuilder } from "objection"

import type { ObjectionOrm } from "../orm/orm"
import { orm } from "../orm/orm"

export function createGraphResolver<Context = unknown>(
  types: Record<string, TableResolver<ObjectionOrm, Context>>,
  options?: GraphResolverOptions<ObjectionOrm, Context>,
) {
  return new ObjectionGraphResolver<Context>(types, options)
}

class ObjectionGraphResolver<Context> extends GraphResolver<ObjectionOrm, Context> {
  constructor(
    public readonly types: Record<string, TableResolver<ObjectionOrm, Context>>,
    public override readonly options: GraphResolverOptions<ObjectionOrm, Context> = {},
  ) {
    super(orm, types, options)
  }

  override resolve<Query extends AnyQueryBuilder>(
    query: Query,
    options: GraphResolveOptions<Context>,
  ): Promise<Query["ResultType"]> {
    return super.resolve(query, options)
  }

  override resolvePage<M extends Model, Query extends QueryBuilder<M, M[]>>(
    query: Query,
    paginator: Paginator<ObjectionOrm, Context>,
    options: GraphResolveOptions<Context>,
  ) {
    return super.resolvePage(query, paginator, options) as QueryBuilder<M, any> // FIXME: infer paginator page type
  }
}
