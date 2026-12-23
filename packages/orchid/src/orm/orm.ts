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

  where(query, field, op, value) {
    return query.where({ [field]: op ? { [op]: value } : value })
  },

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
