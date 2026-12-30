import type { FieldResolveContext, FieldResolverOptions } from "graphql-orm"
import { defineFieldResolver as _defineFieldResolver } from "graphql-orm"
import type { AnySelectQuery, ResultOf, Selectable } from "kern-orm"

import type { KernOrmTypes } from "../orm/orm"

/** Names of the columns of the table of a query. */
export type ColumnName<Q extends AnySelectQuery> = keyof Q["table"]["columns"] & string

/** A function that selects a GraphQL field from a query of its table. */
export type FieldFunction<Q extends AnySelectQuery, Context> = (
  query: Q,
  context: FieldResolveContext<KernOrmTypes, Context>,
) => AnySelectQuery

/** Type-only key from which TypeScript infers the name of the GraphQL field. */
declare const fieldName: unique symbol

/**
 * A resolver for the GraphQL field `Field` on the table that `Q` queries, such as one from `r.field`.
 * `fields` of `r.table` expects this type, from which TypeScript infers the type parameters of `r.field`, `r.relation`, and `r.page`.
 */
export interface KernFieldResolver<
  Q extends AnySelectQuery = AnySelectQuery,
  Context = unknown,
  Field extends string = string,
> extends FieldFunction<Q, Context> {
  // `Field` is a parameter of a function, so that a resolver of any field fits a specific one.
  // The signature of the resolver does not mention it, since it must be the same for all fields.
  // See contributing/decisions/resolving/field-resolver-types.md.
  readonly [fieldName]?: (field: Field) => void
}

/** Replaces the value of a field, given the object with the other loaded fields. */
export type FieldTransform<Value, Context> = (
  value: Value,
  instance: any,
  context: FieldResolveContext<KernOrmTypes, Context>,
) => any

/** The type of the value of a field without a column of its name, which tells how to fix the field. */
interface NotAColumn<Names> {
  readonly "the table has no column with the name of the field; pass the column as `tableField`": Names
}

/**
 * The value of a column.
 * It is `any` when the type of the query does not tell the columns, or when the name of the field is unknown and there is no `tableField`.
 * It is `NotAColumn` when the name of the field is known, but the table has no such column and there is no `tableField`.
 */
type ColumnValue<Q extends AnySelectQuery, Field extends string, Column extends string> =
  string extends ColumnName<Q>
    ? any
    : [Column] extends [never]
      ? string extends Field
        ? any
        : NotAColumn<ColumnName<Q>>
      : Selectable<Q["table"]>[Column]

/** The value that a query selects for a field: `unknown` if it does not select the field, and `any` if the name of the field is unknown. */
type SelectedValue<Q extends AnySelectQuery, Field extends string> = string extends Field
  ? any
  : Field extends keyof ResultOf<Q>
    ? ResultOf<Q>[Field]
    : unknown

/** Options of a field that returns a column, unless a condition gives it `modify`. */
export interface ColumnFieldOptions<
  Q extends AnySelectQuery,
  Context,
  Field extends string,
  Column extends ColumnName<Q>,
  Selected extends AnySelectQuery,
> {
  /** The column, if its name differs from the GraphQL field. */
  tableField?: Column
  /** Selects the value under the name of the GraphQL field, instead of the column. */
  modify?: (query: Q, context: FieldResolveContext<KernOrmTypes, Context>) => Selected
  /**
   * Post-process the value of the column, or the one that `modify` selects.
   * Return a new value or a promise.
   */
  transform?: FieldTransform<
    ColumnValue<Q, Field, Column> | SelectedValue<Selected, Field>,
    Context
  >
}

/** Options of a field whose value a query selects. */
export interface ComputedFieldOptions<
  Q extends AnySelectQuery,
  Context,
  Field extends string,
  Selected extends AnySelectQuery,
> {
  tableField?: ColumnName<Q>
  /** Selects the value under the name of the GraphQL field, instead of the column. */
  modify: (query: Q, context: FieldResolveContext<KernOrmTypes, Context>) => Selected
  /**
   * Post-process the selected value.
   * Write it after `modify`, so that TypeScript infers the type of the value when the name of the field is known.
   * Return a new value or a promise.
   */
  transform?: FieldTransform<SelectedValue<Selected, Field>, Context>
}

/** Creates a resolver that selects the value of a field with `modify` and then transforms it. */
export function defineFieldResolver<
  Q extends AnySelectQuery = AnySelectQuery,
  Context = unknown,
  Field extends string = string,
  Selected extends AnySelectQuery = AnySelectQuery,
>(options: ComputedFieldOptions<Q, Context, Field, Selected>): KernFieldResolver<Q, Context, Field>
/** Creates a resolver that selects a column, or the value of `modify` if there is one, and then transforms it. */
export function defineFieldResolver<
  Q extends AnySelectQuery = AnySelectQuery,
  Context = unknown,
  Field extends string = string,
  Column extends ColumnName<Q> = Extract<Field, ColumnName<Q>>,
  // Without `modify`, the selected value adds nothing to the type of the column.
  Selected extends AnySelectQuery = never,
>(
  options?: ColumnFieldOptions<Q, Context, Field, Column, Selected>,
): KernFieldResolver<Q, Context, Field>
export function defineFieldResolver(
  options?: FieldResolverOptions<KernOrmTypes, any>,
): KernFieldResolver<AnySelectQuery, any> {
  return _defineFieldResolver(options)
}
