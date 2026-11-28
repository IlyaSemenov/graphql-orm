import type {
  GraphResolveOptions,
  GraphResolverOptions,
  Paginator,
  TableResolver,
} from "graphql-orm"
import { GraphResolver } from "graphql-orm"
import type { AnyQueryBuilder, Model, QueryBuilder } from "objection"

import type { ObjectionOrmTypes } from "../orm/orm"
import { orm } from "../orm/orm"

export function createGraphResolver<Context = unknown>(
  types: Record<string, TableResolver<ObjectionOrmTypes, Context>>,
  options?: GraphResolverOptions<ObjectionOrmTypes, Context>,
) {
  return new ObjectionGraphResolver<Context>(types, options)
}

class ObjectionGraphResolver<Context> extends GraphResolver<ObjectionOrmTypes, Context> {
  constructor(
    public readonly types: Record<string, TableResolver<ObjectionOrmTypes, Context>>,
    public override readonly options: GraphResolverOptions<ObjectionOrmTypes, Context> = {},
  ) {
    super(orm, types, options)
  }

  override resolve<Query extends AnyQueryBuilder>(
    query: Query,
    options: GraphResolveOptions<Context, undefined>,
  ): Promise<Query["ResultType"]>
  override resolve<Query extends AnyQueryBuilder>(
    query: Query,
    options: GraphResolveOptions<Context>,
  ): Promise<Query["ResultType"] | undefined>
  override resolve<Query extends AnyQueryBuilder>(
    query: Query,
    options: GraphResolveOptions<Context>,
  ): Promise<Query["ResultType"] | undefined> {
    return super.resolve(query, options)
  }

  override resolvePage<M extends Model, Query extends QueryBuilder<M, M[]>>(
    query: Query,
    paginator: Paginator<ObjectionOrmTypes, Context>,
    options: GraphResolveOptions<Context>,
  ) {
    return super.resolvePage(query, paginator, options) as QueryBuilder<M, any> // FIXME: infer paginator page type
  }
}
