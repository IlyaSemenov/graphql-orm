import type { OrmTypes } from "../orm/orm"
import { runAfterQuery } from "../utils/run-after"

import type { TableResolveContext } from "./table"

export interface FieldResolverOptions<Orm extends OrmTypes, Context> {
  /** Table field (if different from GraphQL field) */
  tableField?: string
  /** Legacy alias for `tableField`. */
  modelField?: string
  /** Custom query modifier (if different than simply selecting a field). */
  modify?: FieldResolveModifier<Orm, Context>
  /** Post-process selected value. Return a new value or a promise. */
  transform?(value: any, instance: any, context: FieldResolveContext<Orm, Context>): any
}

export type FieldResolveModifier<Orm extends OrmTypes, Context> = (
  query: Orm["Query"],
  context: FieldResolveContext<Orm, Context>,
) => Orm["Query"]

/** The context passed to field resolver callbacks. */
export interface FieldResolveContext<Orm extends OrmTypes, Context> extends TableResolveContext<
  Orm,
  Context
> {
  /** GraphQL field */
  field: string
}

// That is a coincidence for now.
export type FieldResolver<Orm extends OrmTypes, Context> = FieldResolveModifier<Orm, Context>

export function parseFieldOptions<
  O extends Pick<FieldResolverOptions<any, any>, "modelField" | "tableField">,
>(options: O): Omit<O, "modelField"> {
  const { tableField, modelField } = options
  if (tableField && modelField) {
    throw new Error(`Both tableField and modelField are defined. Use only one of them.`)
  }
  return { ...options, tableField: tableField || modelField }
}

export function defineFieldResolver<Orm extends OrmTypes, Context>(
  options: FieldResolverOptions<Orm, Context> = {},
): FieldResolver<Orm, Context> {
  const { tableField, modify, transform } = parseFieldOptions(options)

  return function resolve(query, context) {
    const { field } = context
    if (modify) {
      query = modify(query, context)
    } else {
      query = context.graph.orm.selectField(query, {
        field: tableField || field,
        as: field,
      })
    }
    return transformField(query, context, transform)
  }
}

/** Replaces the loaded value of the field with the result of the `transform` option, if there is one. */
export function transformField<Orm extends OrmTypes, Context>(
  query: Orm["Query"],
  context: FieldResolveContext<Orm, Context>,
  transform: FieldResolverOptions<Orm, Context>["transform"],
): Orm["Query"] {
  if (!transform) {
    return query
  }
  const { graph, field } = context
  return runAfterQuery(graph.orm, query, async instance => {
    instance[field] = await transform(instance[field], instance, context)
    return instance
  })
}
