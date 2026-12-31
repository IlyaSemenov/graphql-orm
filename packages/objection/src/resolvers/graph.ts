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
): ObjectionGraphResolver<Context> {
  return new ObjectionGraphResolver<Context>(types, options)
}

/** A graph over models of Objection.js. */
export class ObjectionGraphResolver<Context> extends GraphResolver<ObjectionOrmTypes, Context> {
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
    return shareRunningQuery(super.resolve(query, options))
  }

  override resolvePage<M extends Model, Query extends QueryBuilder<M, M[]>>(
    query: Query,
    paginator: Paginator<ObjectionOrmTypes, Context>,
    options: GraphResolveOptions<Context>,
  ) {
    const page = super.resolvePage(query, paginator, options) as QueryBuilder<M, any> // FIXME: infer paginator page type
    return shareRunningQuery(page)
  }
}

/**
 * Lets several calls of `then` or `catch` share a query that is still running.
 * Objection runs the query on each of these calls, and a GraphQL server can make several of them for one resolver's result.
 * After the query finishes, or with an explicit `execute`, the builder runs it again as usual, with the changes made since.
 * Changes made while it runs do not affect the shared result: to read two different queries at once, clone the builder.
 * The result of an absent selection or of a custom paginator can be something other than a query builder, which is returned as is.
 */
function shareRunningQuery<Result>(query: Result): Result {
  if (typeof (query as Partial<AnyQueryBuilder> | undefined)?.execute !== "function") {
    return query
  }
  const builder = query as Result & AnyQueryBuilder
  let running: Promise<any> | undefined
  const run = () =>
    (running ??= builder.execute().finally(() => {
      running = undefined
    }))
  return Object.assign(builder, {
    then: (...args: Parameters<Promise<any>["then"]>) => run().then(...args),
    catch: (...args: Parameters<Promise<any>["catch"]>) => run().catch(...args),
  })
}
