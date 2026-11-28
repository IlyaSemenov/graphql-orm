import type {
  FilterModifier as _FilterModifier,
  FilterModifiers as _FilterModifiers,
  FilterQueryOptions as _FilterQueryOptions,
  FilterValue,
} from "graphql-orm"
import { filterQuery as _filterQuery } from "graphql-orm"
import type { AnyQueryBuilder } from "objection"

import type { ObjectionOrmTypes } from "./orm/orm"
import { orm } from "./orm/orm"

export type { FilterValue }

export type FilterQueryOptions<Context = undefined> = _FilterQueryOptions<
  ObjectionOrmTypes,
  Context
>

export type FilterModifier<Context = undefined> = _FilterModifier<ObjectionOrmTypes, Context>
export type FilterModifiers<Context = undefined> = _FilterModifiers<ObjectionOrmTypes, Context>

export function filterQuery<Q extends AnyQueryBuilder, Context = undefined>(
  qb: Q,
  filter: FilterValue,
  options?: FilterQueryOptions<Context>,
): Q {
  const modifiers = orm.getTableModifiers(qb.modelClass())
  return _filterQuery(orm, qb, filter, {
    ...options,
    modifiers: {
      ...modifiers,
      ...options?.modifiers,
    },
  } as FilterQueryOptions<Context>) as Q
}
