import type { OrmAdapter, OrmTypes } from "../orm/orm"
import { isPlainObject } from "../utils/is-plain-object"

// TODO: per-field definitions
export type FilterConfig = boolean

export type FieldFilterScalarValue = null | string | number | boolean
export type FieldFilterValue = FieldFilterScalarValue | Exclude<FieldFilterScalarValue, null>[]
export type FilterValue = { [property: string]: FieldFilterValue } | null | undefined

export type FilterQueryOptions<Orm extends OrmTypes, Context = unknown> = {
  modifiers?: FilterModifiers<Orm, Context>
} & (Context extends undefined
  ? {
      context?: Context
    }
  : {
      context: Context
    })

export type FilterModifier<Orm extends OrmTypes, Context> = (
  query: Orm["Query"],
  value: any,
  context: Context,
) => Orm["Query"]

export type FilterModifiers<Orm extends OrmTypes, Context> = Record<
  string,
  FilterModifier<Orm, Context>
>

export function filterQuery<Orm extends OrmTypes, Context>(
  orm: OrmAdapter<Orm>,
  query: Orm["Query"],
  filter: FilterValue,
  options?: FilterQueryOptions<Orm, Context>,
): Orm["Query"] {
  const { context, modifiers } = options ?? {}

  if (!filter) {
    return query
  }
  if (!isPlainObject(filter)) {
    throw new Error(`Invalid filter: ${filter}, must be plain object.`)
  }
  for (const [field, value] of Object.entries(filter)) {
    if (value === undefined) {
      // Support optional GraphQL arguments in filter
      continue
    }
    // Modifiers pass their values to the ORM too.
    orm.assertSafeFilterValue?.(value)
    if (modifiers?.[field]) {
      query = modifiers[field](query, value, context!) // TODO improve types, get rid of !
    } else {
      const [tableField = field, op0] = field.split("__")
      const op = op0?.toLowerCase()
      // TODO: validate op
      query = orm.where(query, tableField, op, value)
    }
  }
  return query
}
