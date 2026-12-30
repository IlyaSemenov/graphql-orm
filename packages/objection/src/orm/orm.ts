import type { OrmAdapter, OrmModifier, OrmTypes } from "graphql-orm"
import { runAfterQuery } from "graphql-orm"
import type {
  AnyModelConstructor,
  AnyQueryBuilder,
  Model,
  ModelClass,
  RelationMappings,
} from "objection"
import { QueryBuilder, ref } from "objection"
import { prepareCursorPagination as prepareObjectionCursorPagination } from "objection-pagination"

// Get rid of this once https://github.com/Vincit/objection.js/issues/2364 is fixed
export function fieldRef(query: AnyQueryBuilder, field: string) {
  return ref(field).from(query.tableRefFor(query.modelClass() as typeof Model))
}

/** The table and query types used by the Objection adapter. */
export type ObjectionOrmTypes = OrmTypes<AnyModelConstructor, AnyQueryBuilder, AnyQueryBuilder>

/** The Objection implementation of the GraphQL resolver operations. */
export const orm: OrmAdapter<ObjectionOrmTypes> = {
  // Reflection

  getTableName(table) {
    return (table as ModelClass<Model>).tableName
  },

  getTableRelations(table) {
    // Static-cast the value to RelationMappings, because if it was a thunk, it would have been already resolved by now.
    const relations = (table as ModelClass<Model>).relationMappings as RelationMappings
    return relations && Object.keys(relations)
  },

  getTableVirtualFields(table) {
    // Pull the list of getter names from Model
    // See https://stackoverflow.com/a/39310917/189806
    return Object.entries(Object.getOwnPropertyDescriptors(table.prototype))
      .filter(([, descriptor]) => typeof descriptor.get === "function")
      .map(([key]) => key)
  },

  getTableModifiers(table) {
    const modifiers = (table as ModelClass<Model>).modifiers
    return modifiers
      ? Object.entries(modifiers).reduce<Record<string, OrmModifier<AnyQueryBuilder>>>(
          (modifiers, [field, modifier]) => {
            // Objection modifiers return void, convert them to return query
            if (typeof modifier === "function") {
              modifiers[field] = (query, ...args) => {
                modifier(query, ...args)
                return query
              }
            }
            return modifiers
          },
          {},
        )
      : undefined
  },

  getQueryTable(query) {
    return query.modelClass().tableName
  },

  // Select

  selectField(query, { field, as }) {
    return query.select(fieldRef(query, field).as(as))
  },

  selectRelation(query, { relation, as, modify }) {
    return query.withGraphFetched(`${relation} as ${as}`).modifyGraph(as, query => modify(query))
  },

  selectPaginatedRelation(query, { relation, as, modify }) {
    // withGraphFetched attaches rows to the parent and discards the page produced by the subquery's runAfter hook.
    // Capture the page before attachment and restore it on the parent afterward.
    let page: unknown
    query = this.selectRelation(query, {
      relation,
      as,
      modify(subquery) {
        return modify(subquery).runAfter(result => {
          page = result
        })
      },
    })
    return runAfterQuery(this, query, instance => {
      instance[as] = page
      return instance
    })
  },

  // Find

  where(query, { field, name, op, value }) {
    // A client's name stays as it is, since it can also refer to a column of a table that the application joins.
    const column = name === undefined ? field : fieldRef(query, field)
    op = op?.toLowerCase()
    op = op ? { equals: "=", exact: "=", lt: "<", lte: "<=", gt: ">", gte: ">=" }[op] || op : "="
    if (op === "=" && value === null) {
      // TODO: test if this is actually needed
      return query.whereNull(column)
    } else {
      return query.where(column, op, value)
    }
  },

  // Pagination helpers

  prepareCursorPagination(query, options) {
    const prepared = prepareObjectionCursorPagination(query, options)
    return {
      query: prepared.query,
      getPage(nodes) {
        const page = prepared.finalize(nodes)
        return { nodes: page.items, cursor: page.nextCursor }
      },
    }
  },

  setQueryPageResult(query, getPage) {
    query.runAfter(nodes => {
      if (!Array.isArray(nodes)) {
        throw new TypeError(`Paginator called for single result query.`)
      }
      return getPage(nodes)
    })
    return query
  },

  // Misc

  runAfterQuery(query, fn) {
    return query.runAfter(result => fn(result))
  },

  preventSelectAll(query) {
    const { idColumn } = query.modelClass()
    // A model without an ID column has no column to select instead of all of them.
    if (idColumn && !query.has((QueryBuilder as any).SelectSelector)) {
      query.select(fieldRef(query, typeof idColumn === "string" ? idColumn : idColumn[0]!))
    }
    return query
  },
}
