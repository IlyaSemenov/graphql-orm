import type { SimpleFieldResolver, TableFilterModifier, TableResolverOptions } from "graphql-orm"
import { TableResolver } from "graphql-orm"
import type { Table } from "orchid-orm"

import type { OrchidOrmTypes } from "../orm/orm"
import { orm } from "../orm/orm"

/** Column names accepted by Orchid's aliased selects, and relation names resolved by the graph. */
export type TableField<T extends Table> =
  | (keyof T["shape"] & string)
  | `${T["table"] & string}.${keyof T["shape"] & string}`
  | (keyof T["relations"] & string)

/** A declared modifier name whose deferred lookup keeps field mappings from introducing new names. */
type DeclaredModifierName<Name extends string> = [Name][Name extends string ? 0 : never]

/**
 * Field mappings that check literal source names and accept names supplied as dynamic strings.
 * The union is on the options so TypeScript can infer different fields in each conditional branch while typing resolver callbacks.
 */
type FieldMappingOptions<Fields, Resolver> =
  // The dictionary provides completions even in branches with different GraphQL field names.
  | { fields?: Record<string, Resolver> }
  // A dynamic source exempts only its own field from name checking.
  | { fields?: { [K in keyof Fields as string extends Fields[K] ? never : K]?: Resolver } }

/**
 * Options of a resolver of an Orchid table.
 * Literal sources in `fields` can name columns, relations, or the declared `modifiers`.
 * `extraFilterColumns` accepts only names of columns.
 */
export type OrchidTableResolverOptions<
  T extends Table,
  Context,
  ModifierName extends string,
  Fields extends Record<string, unknown>,
> = TableResolverOptions<OrchidOrmTypes, Context> & {
  fields?: Fields
  extraFilterColumns?: readonly (keyof T["shape"] & string)[]
  // The named record infers keys from each branch, and the dictionary accepts branches that omit some keys.
  modifiers?:
    | Record<ModifierName, TableFilterModifier<OrchidOrmTypes, Context>>
    | TableResolverOptions<OrchidOrmTypes, Context>["modifiers"]
} & FieldMappingOptions<
    Fields,
    SimpleFieldResolver<OrchidOrmTypes, Context, TableField<T> | DeclaredModifierName<ModifierName>>
  >

/** A resolver that maps GraphQL fields to an Orchid table. */
export function defineTableResolver<
  Context = unknown,
  T extends Table = Table,
  // With only an explicit Context argument, TypeScript uses the broad Table default.
  ModifierName extends string = Table extends T ? string : never,
  Fields extends Record<string, unknown> = Record<string, unknown>,
>(
  table: T,
  options: OrchidTableResolverOptions<T, Context, ModifierName, Fields> = {},
): TableResolver<OrchidOrmTypes, Context> {
  return new TableResolver(orm, table, options)
}
