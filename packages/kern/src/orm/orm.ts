import { paginateByCursor } from "@kern-orm/pagination"
import type { OrmAdapter, OrmTypes, SelectRelationOptions } from "graphql-orm"
import type {
  AnySelectQuery,
  ListQueryState,
  QueryBinding,
  SelectQuery,
  TransformedQueryOf,
} from "kern-orm"
import { relationNamesOf } from "kern-orm"

import { applyFilterOperator } from "./filter-operators"
import { collectPlan, getCurrentPlan } from "./result-plan"

/**
 * The table and query types used by the kern-orm adapter.
 * A table is given by its query, such as `db.post`, which has its relations.
 * A paginator returns a query, such as of `transform`, or a promise when it runs the query of a root page itself.
 */
export type KernOrmTypes = OrmTypes<
  AnySelectQuery,
  AnySelectQuery,
  AnySelectQuery | TransformedQueryOf<ListQueryState, any, QueryBinding> | PromiseLike<any>
>

/** Columns and relations by their names, as the callbacks of a query receive them. */
type QueryRefs = Record<string, any>

/** Returns the name of the table of a query, with its PostgreSQL schema if the table declares it. */
function getTableName({ table }: AnySelectQuery): string {
  return table.schemaName ? `${table.schemaName}.${table.name}` : table.name
}

/** Rejects a name that is not a column of the table, such as a relation or a field that only GraphQL has. */
function requireColumn(query: AnySelectQuery, name: string): void {
  if (!Object.hasOwn(query.table.columns, name)) {
    throw new Error(`Table ${getTableName(query)} has no column "${name}".`)
  }
}

/** Rejects a name that is not a relation of the table, such as a column. */
function requireRelation(query: AnySelectQuery, name: string): void {
  if (!relationNamesOf(query).includes(name)) {
    throw new Error(`Table ${getTableName(query)} has no relation "${name}".`)
  }
}

function selectRelation(
  query: AnySelectQuery,
  { relation, as, modify }: SelectRelationOptions<AnySelectQuery, KernOrmTypes["QueryTransform"]>,
): AnySelectQuery {
  requireRelation(query, relation)
  const parentPlan = getCurrentPlan()
  // The query would replace the first selection, and give its rows under every alias of the field.
  if (parentPlan.hasRelation(as)) {
    throw new Error(
      `Selecting ${as} of table ${getTableName(query)} several times with different arguments is not supported.`,
    )
  }
  return query.select((refs: QueryRefs) => {
    const { result, plan } = collectPlan(() => modify(refs[relation]))
    parentPlan.setRelation(as, plan)
    return { [as]: result as AnySelectQuery }
  })
}

/** The kern-orm implementation of the GraphQL resolver operations. */
export const orm: OrmAdapter<KernOrmTypes> = {
  // Reflection

  getTableName,

  getTableRelations: relationNamesOf,

  getTableVirtualFields() {
    // Not supported by kern-orm.
    return []
  },

  getTableModifiers() {
    return undefined
  },

  getQueryTable: getTableName,

  // Select

  selectField(query, { field, as }) {
    requireColumn(query, field)
    return query.select((refs: QueryRefs) => ({ [as]: refs[field] }))
  },

  selectRelation,

  selectPaginatedRelation(query, { modify, ...options }) {
    return selectRelation(query, {
      ...options,
      modify(subquery) {
        const page: unknown = modify(subquery)
        // Types allow a promise, since the paginator of a root page can return it.
        if (page instanceof Promise) {
          // The error below replaces that of the promise, which nothing else would handle.
          page.catch(() => {})
          throw new Error("A paginator of a relation must return a query rather than a promise.")
        }
        return page as KernOrmTypes["QueryTransform"]
      },
    })
  },

  // Find

  // The adapter needs no `assertSafeFilterValue`: kern-orm recognizes queries and expressions by symbols and classes, which JSON cannot have.
  where(query, field, op, value) {
    // `where` also takes conditions on relations, which would let clients read the related tables.
    requireColumn(query, field)
    return op
      ? query.where((refs: QueryRefs) => applyFilterOperator(refs[field], field, op, value))
      : query.where({ [field]: value })
  },

  // Pagination helpers

  prepareCursorPagination(query, { cursor, fields = [], limit }) {
    for (const { field, dir } of fields) {
      query = query.orderBy({ [field]: dir === "DESC" ? "desc" : "asc" })
    }
    return {
      query: paginateByCursor(
        query as SelectQuery<ListQueryState, QueryBinding>,
        { limit },
        // A client can pass `null` for the first page.
        { cursor: cursor ?? undefined },
      ) as unknown as AnySelectQuery,
      getPage: (page: any) => ({ nodes: page.items, cursor: page.nextCursor }),
    }
  },

  setQueryPageResult(query, getPage) {
    return query.transform(getPage)
  },

  // Misc

  runAfterQuery(query, fn) {
    getCurrentPlan().addCallback(fn)
    return query
  },

  preventSelectAll(query) {
    // A query of kern-orm selects nothing by default.
    return query
  },
}
