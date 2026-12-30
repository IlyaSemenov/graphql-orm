import type { OrmAdapter, OrmTypes, SelectRelationOptions } from "graphql-orm"
import type { Query, Table } from "orchid-orm"
import { prepareCursorPagination as prepareOrchidCursorPagination } from "orchid-pagination"

import type { PreparedPage } from "./transforms"
import { getPlan, getTransforms, joinTransforms, setPlan, setTransforms } from "./transforms"

/** The table and query types used by the Orchid adapter. */
export type OrchidOrmTypes = OrmTypes<
  Table,
  Query,
  // TODO: Type as QueryTransform once it's published.
  Pick<Promise<any>, "then" | "catch">
>

// Orchid accepts both regular and transformed relation subqueries in the same select callback.
function selectRelation(
  query: Query,
  { relation, as, modify }: SelectRelationOptions<Query, Query | OrchidOrmTypes["QueryTransform"]>,
) {
  const selected = query.select({
    // The relation is chosen by its runtime name.
    [as]: (q: any) => joinTransforms(modify(q[relation]) as Query),
  } as any)
  const plan = getPlan(selected)
  return setPlan(selected, { ...plan, relations: [...plan.relations, as] })
}

/** A column of the query source and the operators Orchid defines for its type. */
interface QueryColumn {
  operators: object
}

/** Returns the named column of the query source, or `undefined` if it does not exist. */
function getColumn(query: Query, name: string) {
  // Older supported versions of Orchid use `shape` instead of `selectShape`.
  const { selectShape, shape } = query.q as {
    selectShape?: Record<string, QueryColumn>
    shape?: Record<string, QueryColumn>
  }
  const columns = (selectShape ?? shape)!
  return Object.prototype.hasOwnProperty.call(columns, name) ? columns[name] : undefined
}

/** Returns the matching operator name in Orchid's original case, or `undefined` if no operator matches. */
function findOperatorName(column: QueryColumn, op: string) {
  const names = Object.keys(column.operators)
  return names.find(name => name.toLowerCase() === op.toLowerCase())
}

/** Throws an error if a client's value has, at any depth, an object that some version of Orchid takes for a query. */
function assertNoQueries(value: unknown): void {
  if (typeof value !== "object" || value === null) {
    return
  }
  if ("__isQuery" in value || "toSQL" in value) {
    throw new Error("Invalid filter: a value must not be a query.")
  }
  if (Array.isArray(value) || isJsonObject(value)) {
    Object.values(value).forEach(assertNoQueries)
  }
}

/** Whether an object can come from the JSON of a client, unlike an instance of a class that a custom scalar creates, such as a date. */
function isJsonObject(value: object) {
  const prototype = Object.getPrototypeOf(value)
  return prototype === null || Object.getPrototypeOf(prototype) === null
}

/** The Orchid implementation of the GraphQL resolver operations. */
export const orm: OrmAdapter<OrchidOrmTypes> = {
  // Reflection

  getTableName(table) {
    return table.table!
  },

  getTableRelations(table) {
    return Object.keys(table.relations)
  },

  getTableVirtualFields() {
    // Not supported by Orchid.
    return []
  },

  getTableModifiers() {
    return undefined
  },

  getQueryTable(query) {
    if (!query.table) {
      throw new Error("Query must have table.")
    }
    return query.table
  },

  // Select

  selectField(query, { field, as }) {
    return query.select({ [as]: field })
  },

  selectRelation,
  selectPaginatedRelation: selectRelation,

  // Find

  where(query, { field, name, op, value }) {
    // The source of a field can have the name of the table, such as `post.text`, unlike a name from a client.
    if (name !== undefined && field.startsWith(`${query.table}.`)) {
      field = field.slice(`${query.table}.`.length)
    }
    // Orchid inserts parts of its special keys, and unknown column names in some versions, into SQL unescaped.
    const column = getColumn(query, field)
    if (!column) {
      throw new Error(`Invalid filter: unknown column ${field}.`)
    }
    if (!op) {
      return query.where({ [field]: value })
    }
    const operatorName = findOperatorName(column, op)
    if (!operatorName) {
      throw new Error(`Invalid filter: unknown operator ${op} for column ${name ?? field}.`)
    }
    return query.where({ [field]: { [operatorName]: value } })
  },

  assertSafeFilterValue: assertNoQueries,

  // Pagination helpers

  prepareCursorPagination(query, { cursor, fields, limit }) {
    if (fields) {
      query = query.clear("order")
      for (const { field, dir } of fields) {
        query = query.order({ [field]: dir })
      }
    }
    const plan = getPlan(query)
    const prepared = prepareOrchidCursorPagination(
      setTransforms(query, []) as never,
      { limit },
      { cursor },
    )
    // The paginator remembers the sort values of the last rows only, while a nested query loads rows for many parents.
    // Its own transforms and `finalize` therefore run together, and the cursor waits for the other transforms.
    const captureTransforms = getTransforms(prepared.query) as unknown as ((rows: any[]) => any[])[]
    let currentCursor: string | undefined
    const preparePage = (rows: any[]): PreparedPage => {
      for (const capture of captureTransforms) {
        rows = capture(rows)
      }
      const { items, nextCursor } = prepared.finalize(rows as never)
      return {
        nodes: items,
        activate() {
          currentCursor = nextCursor
        },
      }
    }
    return {
      query: setPlan(prepared.query, { ...plan, preparePage }),
      getPage: nodes => ({ nodes, cursor: currentCursor }),
    }
  },

  setQueryPageResult(query, getPage) {
    return query.transform(nodes => getPage(nodes as any))
  },

  // Misc

  runAfterQuery(query, fn) {
    // Not `query.afterQuery`: Orchid skips it in nested queries and calls it before nested pages are built.
    const plan = getPlan(query)
    return setPlan(query, { ...plan, objectCallbacks: [...plan.objectCallbacks, fn] })
  },

  preventSelectAll(query) {
    // Not needed in Orchid
    return query
  },
}
