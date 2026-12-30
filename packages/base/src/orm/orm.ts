import type { GetPageFn } from "../paginators/base"

/** A query modifier supplied by the ORM. */
export type OrmModifier<Query> = (query: Query, ...args: any[]) => Query

/** A field that orders a query, with its direction. */
export interface SortOrder {
  field: string
  dir: "ASC" | "DESC"
  // TODO: add nulls first/last
}

/** A relation selected under the name `as`, such as that of the GraphQL field, together with the query that loads its value. */
export interface SelectRelationOptions<Query, Result> {
  relation: string
  as: string
  modify: (subquery: Query) => Result
}

/** A condition of a client's filter, such as `name__startsWith: "A"`. */
// Not an interface: declarations of consumers would have to name it, while the public packages do not export it.
export type FilterCondition = {
  /** With `name`, a source from the application, which can be anything that `selectField` accepts; otherwise, a column that the client chooses. */
  field: string
  /** The name that the client uses for `field`, such as the GraphQL field; the errors that the adapter throws for `op` and `value` must show it instead of `field`. */
  name?: string
  /** The operator in the client's letter case, or `undefined` to match the value. */
  op: string | undefined
  value: any
}

/**
 * The types of a table, a query, and a query transformed into a page for one ORM.
 * Standalone resolver factories use the defaults until a concrete ORM is known.
 */
export interface OrmTypes<Table = any, Query = any, QueryTransform = any> {
  Table: Table
  Query: Query
  QueryTransform: QueryTransform
}

/** The operations used to resolve GraphQL selections with one ORM. */
export interface OrmAdapter<Orm extends OrmTypes> {
  // Reflection

  /** ORM table -> db table */
  getTableName(table: Orm["Table"]): string

  /** ORM table -> relation names */
  getTableRelations(table: Orm["Table"]): string[]

  /** ORM table -> virtual fields */
  getTableVirtualFields(table: Orm["Table"]): string[]

  getTableModifiers(table: Orm["Table"]): Record<string, OrmModifier<Orm["Query"]>> | undefined

  /** ORM query -> db table */
  getQueryTable(query: Orm["Query"]): string

  // Select

  selectField(query: Orm["Query"], opts: { field: string; as: string }): Orm["Query"]

  selectRelation(
    query: Orm["Query"],
    opts: SelectRelationOptions<Orm["Query"], Orm["Query"]>,
  ): Orm["Query"]

  /** Load a related page into the property `as` of the parent. */
  selectPaginatedRelation(
    query: Orm["Query"],
    opts: SelectRelationOptions<Orm["Query"], Orm["QueryTransform"]>,
  ): Orm["Query"]

  // Find

  /**
   * Add a condition of a client's filter.
   * The adapter must not let a client add anything but a condition on a column, and must accept the ORM's operators in any letter case.
   */
  where(query: Orm["Query"], condition: FilterCondition): Orm["Query"]

  /**
   * Throw an error if the ORM would run a value of a client's filter as a query.
   * Define it for an ORM that recognizes queries by properties that a client can send as JSON.
   */
  assertSafeFilterValue?(value: unknown): void

  // Pagination helpers

  prepareCursorPagination(
    query: Orm["Query"],
    options: { cursor?: string; fields?: SortOrder[]; limit: number },
  ): { query: Orm["Query"]; getPage: GetPageFn }

  setQueryPageResult(query: Orm["Query"], getPage: GetPageFn): Orm["QueryTransform"]

  // Misc

  /** Set ORM query to run callback afterwards */
  runAfterQuery(query: Orm["Query"], fn: (result: any) => any): Orm["Query"]

  /** Prevent `SELECT *` by explicitly selecting ID */
  preventSelectAll(query: Orm["Query"]): Orm["Query"]
}
