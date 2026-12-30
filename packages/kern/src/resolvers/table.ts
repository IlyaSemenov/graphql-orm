import type { TableResolveContext, TableResolverOptions } from "graphql-orm"
import { TableResolver } from "graphql-orm"
import type { AnySelectQuery, RelationNameOf } from "kern-orm"

import type { KernOrmTypes } from "../orm/orm"
import { orm } from "../orm/orm"

import type { ColumnName, FieldFunction, KernFieldResolver } from "./field"

/** Names of the columns and the relations that a field can resolve from. */
export type TableField<Q extends AnySelectQuery> = ColumnName<Q> | RelationNameOf<Q>

/** Options of a table resolver, whose callbacks receive a query with the columns and the relations of the table. */
export interface KernTableResolverOptions<
  Q extends AnySelectQuery,
  Context,
  Field extends string = string,
> extends Omit<
  TableResolverOptions<KernOrmTypes, Context>,
  "extraFilterColumns" | "fields" | "modifiers" | "modify"
> {
  /** How to resolve each GraphQL field: `true` for the column or relation of the same name, its name, or a function that selects the field. */
  // The mapped type gives each resolver the name of its field; its fields are optional, so that branches of a condition can list different ones.
  // The record types functions under computed names and rejects `undefined`; it takes any string, since the mapped type already checks the names, and checking them twice is slow.
  fields?: {
    [Name in Field]?: true | TableField<Q> | KernFieldResolver<Q, Context, Name>
  } & Record<string, true | string | FieldFunction<Q, Context>>
  /** Named filters that clients can use along with those on columns. */
  modifiers?: Record<
    string,
    (query: Q, value: any, context: TableResolveContext<KernOrmTypes, Context>) => AnySelectQuery
  >
  /** Names of columns that restricted filters accept too, such as of a column that no field exposes or that a field exposes under another name. */
  extraFilterColumns?: readonly ColumnName<Q>[]
  /** Changes every query of the type, such as to restrict its rows. */
  modify?: (query: Q, context: TableResolveContext<KernOrmTypes, Context>) => AnySelectQuery
}

/** Creates a resolver that maps GraphQL fields to the table of a query, such as `db.post`. */
export function defineTableResolver<
  Context = unknown,
  Q extends AnySelectQuery = AnySelectQuery,
  Field extends string = string,
>(
  table: Q,
  options?: KernTableResolverOptions<Q, Context, Field>,
): TableResolver<KernOrmTypes, Context> {
  // The callbacks take queries of the table, and the graph checks that it passes them no others.
  return new TableResolver(
    orm,
    table,
    options as TableResolverOptions<KernOrmTypes, Context> | undefined,
  )
}
