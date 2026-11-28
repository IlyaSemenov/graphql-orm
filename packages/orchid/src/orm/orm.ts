import type { OrmAdapter, SelectRelationOptions } from "graphql-orm"
import type { Query, Table } from "orchid-orm"
import { prepareCursorPagination as prepareOrchidCursorPagination } from "orchid-pagination"

export type OrchidOrm = OrmAdapter<
  Table,
  Query,
  // TODO: Type as QueryTransform once it's published.
  Pick<Promise<any>, "then" | "catch">
>

// Orchid accepts both regular and transformed relation subqueries in the same select callback.
function selectRelation(
  query: Query,
  { relation, as, modify }: SelectRelationOptions<Query, Query | OrchidOrm["QueryTransform"]>,
) {
  return query.select({
    // The relation is chosen by its runtime name.
    [as]: (q: any) => modify(q[relation]),
  } as any)
}

export const orm: OrchidOrm = {
  Table: undefined as unknown as OrchidOrm["Table"],
  Query: undefined as unknown as OrchidOrm["Query"],
  QueryTransform: undefined as unknown as OrchidOrm["QueryTransform"],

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
    const prepared = prepareOrchidCursorPagination(query as never, { limit }, { cursor })
    return {
      query: prepared.query,
      getPage(nodes) {
        const page = prepared.finalize(nodes as never)
        return { nodes: page.items, cursor: page.nextCursor }
      },
    }
  },

  setQueryPageResult(query, getPage) {
    return query.transform(nodes => getPage(nodes as any))
  },

  // Misc

  runAfterQuery(query, fn) {
    return query.afterQuery(data => fn(data))
  },

  preventSelectAll(query) {
    // Not needed in Orchid
    return query
  },
}
