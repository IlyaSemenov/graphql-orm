import type { GraphResolveOptions, GraphResolverOptions, TableResolver } from "graphql-orm"
import { GraphResolver } from "graphql-orm"
import type { Query } from "orchid-orm"

import type { OrchidOrmTypes } from "../orm/orm"
import { orm } from "../orm/orm"
import { joinTransforms, joinTransformsOnStart } from "../orm/transforms"

export function createGraphResolver<Context = unknown>(
  types: Record<string, TableResolver<OrchidOrmTypes, Context>>,
  options?: GraphResolverOptions<OrchidOrmTypes, Context>,
): OrchidGraphResolver<Context> {
  return new OrchidGraphResolver<Context>(types, options)
}

/** An Orchid query whose cardinality matches the expected GraphQL result. */
type OrchidResolveQuery<T> = Query & {
  returnType: unknown extends T
    ? undefined | "all" | "one" | "oneOrThrow"
    : T extends unknown[]
      ? undefined | "all"
      : T extends undefined
        ? "one"
        : "oneOrThrow"
}

/** A graph over tables of Orchid ORM. */
export class OrchidGraphResolver<Context> extends GraphResolver<OrchidOrmTypes, Context> {
  constructor(
    public readonly types: Record<string, TableResolver<OrchidOrmTypes, Context>>,
    public override readonly options: GraphResolverOptions<OrchidOrmTypes, Context> = {},
  ) {
    super(orm, types, options)
  }

  override resolve<T>(
    query: OrchidResolveQuery<T>,
    options: GraphResolveOptions<Context, undefined>,
  ): Promise<T>
  override resolve<T>(
    query: OrchidResolveQuery<T>,
    options: GraphResolveOptions<Context>,
  ): Promise<T | undefined>
  override resolve<T>(
    query: OrchidResolveQuery<T>,
    options: GraphResolveOptions<Context>,
  ): Promise<T | undefined> {
    return runQuery(super.resolve<T>(query, options))
  }

  override resolvePage(
    ...args: Parameters<GraphResolver<OrchidOrmTypes, Context>["resolvePage"]>
  ): Promise<any> {
    return runQuery(super.resolvePage(...args))
  }

  override _resolveType(
    ...args: Parameters<GraphResolver<OrchidOrmTypes, Context>["_resolveType"]>
  ): Query {
    // A custom paginator can run the query itself.
    return joinTransformsOnStart(super._resolveType(...args))
  }
}

/**
 * Runs a resolved query and waits for its transforms.
 * An absent selection resolves to `undefined` without a query.
 */
async function runQuery(query: unknown): Promise<any> {
  return query instanceof Promise ? query : joinTransforms(query as Query)
}
