import type { GetPageFn } from "../paginators/base"

export type OrmModifier<Orm extends OrmAdapter> = (
  query: Orm["Query"],
  ...args: any[]
) => Orm["Query"]

export interface SortOrder {
  field: string
  dir: "ASC" | "DESC"
  // TODO: add nulls first/last
}

/** A relation selected under a GraphQL field name, together with the query that loads its value. */
export interface SelectRelationOptions<Query, Result> {
  relation: string
  as: string
  modify: (subquery: Query) => Result
}

export interface OrmAdapter<Table = any, Query = any, QueryTransform = any> {
  // Types

  Table: Table
  Query: Query
  QueryTransform: QueryTransform

  // Reflection

  /** ORM table -> db table */
  getTableName(table: Table): string

  /** ORM table -> relation names */
  getTableRelations(table: Table): string[]

  /** ORM table -> virtual fields */
  getTableVirtualFields(table: Table): string[]

  getTableModifiers(table: Table): Record<string, OrmModifier<this>> | undefined

  /** ORM query -> db table */
  getQueryTable(query: Query): string

  // Select

  selectField(query: Query, opts: { field: string; as: string }): Query

  selectRelation(query: Query, opts: SelectRelationOptions<Query, Query>): Query

  /** Load a related page into the requested field on the parent. */
  selectPaginatedRelation(query: Query, opts: SelectRelationOptions<Query, QueryTransform>): Query

  // Find

  where(query: Query, field: string, op: string | undefined, value: any): Query

  // Pagination helpers

  prepareCursorPagination(
    query: Query,
    options: { cursor?: string; fields?: SortOrder[]; limit: number },
  ): { query: Query; getPage: GetPageFn }

  setQueryPageResult(query: Query, getPage: GetPageFn): QueryTransform

  // Misc

  /** Set ORM query to run callback afterwards */
  runAfterQuery(query: Query, fn: (result: any) => any): Query

  /** Prevent `SELECT *` by explicitly selecting ID */
  preventSelectAll(query: Query): Query
}
