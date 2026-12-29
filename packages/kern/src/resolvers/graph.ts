import type {
  GraphResolveOptions,
  GraphResolverOptions,
  PaginateContext,
  Paginator,
  TableResolver,
} from "graphql-orm"
import { GraphResolver } from "graphql-orm"
import type { AnySelectQuery, BoundSelectQuery, RecordListQueryState } from "kern-orm"

import type { KernOrmTypes } from "../orm/orm"
import { orm } from "../orm/orm"
import { collectPlan, getCurrentPlan } from "../orm/result-plan"

/** Creates a graph that resolves the GraphQL types of `types` with their table resolvers. */
export function createGraphResolver<Context = unknown>(
  types: Record<string, TableResolver<KernOrmTypes, Context>>,
  options?: GraphResolverOptions<KernOrmTypes, Context>,
): KernGraphResolver<Context> {
  return new KernGraphResolver<Context>(types, options)
}

/** A record of a query; unlike an object type, it does not accept arrays and values. */
type QueryRecord = Record<string, unknown>

/** The result of a query of records whose cardinality and value for a missing record match the expected GraphQL result. */
type ExpectedRecords<T> = unknown extends T
  ? QueryRecord | QueryRecord[] | null | undefined
  : | ([NonNullable<T>] extends [readonly unknown[]] ? QueryRecord[] : QueryRecord)
    | (null extends T ? null : never)
    | (undefined extends T ? undefined : never)

/** A query of a `Db`, which runs when awaited, with the given result. */
type BoundQuery<Result> = AnySelectQuery & PromiseLike<Result>

/** A paginator of a root page, which, unlike that of a relation, can run the query itself and return a promise of the page. */
export interface RootPaginator<Context> extends Pick<Paginator<KernOrmTypes, Context>, "path"> {
  paginate(
    query: BoundSelectQuery<RecordListQueryState & { readonly result: QueryRecord }>,
    context: PaginateContext<KernOrmTypes, Context>,
  ): KernOrmTypes["QueryTransform"]
}

/** A graph over tables of kern-orm. */
export class KernGraphResolver<Context> extends GraphResolver<KernOrmTypes, Context> {
  constructor(
    types: Record<string, TableResolver<KernOrmTypes, Context>>,
    options?: GraphResolverOptions<KernOrmTypes, Context>,
  ) {
    super(orm, types, options)
  }

  // `NoInfer` leaves `T` to the expected type of the result: the records of the query have no fields yet.
  override resolve<T>(
    query: BoundQuery<ExpectedRecords<NoInfer<T>>>,
    options: GraphResolveOptions<Context, undefined>,
  ): Promise<T>
  override resolve<T>(
    query: BoundQuery<ExpectedRecords<NoInfer<T>>>,
    options: GraphResolveOptions<Context>,
  ): Promise<T | undefined>
  override resolve<T>(
    query: AnySelectQuery,
    options: GraphResolveOptions<Context>,
  ): Promise<T | undefined> {
    return runQuery(() => super.resolve<T>(query, options))
  }

  override resolvePage(
    query: BoundQuery<QueryRecord[]>,
    paginator: RootPaginator<Context>,
    options: GraphResolveOptions<Context>,
  ): Promise<any> {
    return runQuery(() => super.resolvePage(query, paginator, options))
  }

  override _resolvePage(
    ...args: Parameters<GraphResolver<KernOrmTypes, Context>["_resolvePage"]>
  ): KernOrmTypes["QueryTransform"] {
    const [, paginator] = args
    getCurrentPlan().path = paginator.path
    return super._resolvePage(...args)
  }
}

/** Runs the query that `build` returns, and then the callbacks of the graph on its result. */
async function runQuery(build: () => unknown): Promise<any> {
  const { result, plan } = collectPlan(build)
  const value = await result
  await plan.run(value)
  return value
}
