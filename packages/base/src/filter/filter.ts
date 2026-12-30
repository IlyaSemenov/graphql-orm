import type { OrmAdapter, OrmTypes } from "../orm/orm"
import { getOwnValue } from "../utils/get-own-value"
import { isPlainObject } from "../utils/is-plain-object"

// TODO: per-field definitions
export type FilterConfig = boolean

export type FieldFilterScalarValue = null | string | number | boolean
export type FieldFilterValue = FieldFilterScalarValue | Exclude<FieldFilterScalarValue, null>[]
export type FilterValue = { [property: string]: FieldFilterValue } | null | undefined

export type FilterQueryOptions<Orm extends OrmTypes, Context = unknown> = {
  modifiers?: FilterModifiers<Orm, Context>
  /**
   * The names that the filter accepts along with those of `modifiers`: `true` for the column of the same name, or the name of the column.
   * Without it, the filter accepts every column of the table.
   */
  fields?: Record<string, true | string>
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

/** Applies a client's filter to a query that has no GraphQL type. */
export function filterQuery<Orm extends OrmTypes, Context>(
  orm: OrmAdapter<Orm>,
  query: Orm["Query"],
  filter: FilterValue,
  options?: FilterQueryOptions<Orm, Context>,
): Orm["Query"] {
  const { context, modifiers, fields } = options ?? {}
  return applyFilter<Orm, Context>(orm, query, filter, {
    modifiers,
    context: context!, // TODO improve types, get rid of !
    sources: new Map(
      Object.entries(fields ?? {}).map(([name, source]) => [name, source === true ? name : source]),
    ),
    allowAllColumns: !fields,
  })
}

/** What a client's filter can use. */
export interface ApplyFilterOptions<Orm extends OrmTypes, Context> {
  modifiers?: FilterModifiers<Orm, Context>
  context: Context
  /** The columns by the names that clients use for them, as the application configures them. */
  sources?: ReadonlyMap<string, string>
  /** Whether a name without a source refers to the column of this name, rather than being an error. */
  allowAllColumns: boolean
  /** The GraphQL type to name in errors. */
  type?: string
}

/** Applies a client's filter to a query, and throws an error for a key that it does not accept. */
export function applyFilter<Orm extends OrmTypes, Context>(
  orm: OrmAdapter<Orm>,
  query: Orm["Query"],
  filter: FilterValue,
  { modifiers, context, sources, allowAllColumns, type }: ApplyFilterOptions<Orm, Context>,
): Orm["Query"] {
  if (!filter) {
    return query
  }
  if (!isPlainObject(filter)) {
    throw new Error(`Invalid filter: ${filter}, must be plain object.`)
  }
  for (const [key, value] of Object.entries(filter)) {
    if (value === undefined) {
      // Support optional GraphQL arguments in filter
      continue
    }
    // Modifiers pass their values to the ORM too.
    orm.assertSafeFilterValue?.(value)
    const modifier = getOwnValue(modifiers, key)
    if (modifier) {
      // A modifier can use the others through `this`.
      query = modifier.call(modifiers, query, value, context)
    } else {
      const [name = key, op] = key.split("__")
      const source = sources?.get(name)
      if (source !== undefined) {
        query = orm.where(query, { field: source, name, op, value })
      } else if (allowAllColumns) {
        query = orm.where(query, { field: name, op, value })
      } else {
        // The client must not learn whether the table has such a column.
        throw new Error(`Invalid filter: unknown key "${key}"${type ? ` for type ${type}` : ""}.`)
      }
    }
  }
  return query
}
