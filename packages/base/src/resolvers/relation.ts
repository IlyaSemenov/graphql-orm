import type { FilterConfig } from "../filter"
import type { OrmTypes } from "../orm/orm"

import type { FieldResolver, FieldResolverOptions } from "./field"
import { parseFieldOptions, transformField } from "./field"
import type { TableResolveModifier } from "./table"

export interface RelationResolverOptions<Orm extends OrmTypes, Context> extends Omit<
  FieldResolverOptions<Orm, Context>,
  "modify"
> {
  filters?: FilterConfig
  modify?: TableResolveModifier<Orm, Context>
}

export function defineRelationResolver<Orm extends OrmTypes, Context>(
  options: RelationResolverOptions<Orm, Context> = {},
): FieldResolver<Orm, Context> {
  const { tableField, filters, modify, transform } = parseFieldOptions(options)

  return function resolve(query, context) {
    const { graph, field } = context
    query = graph.orm.selectRelation(query, {
      relation: tableField || field,
      as: field,
      modify(subquery) {
        subquery = graph._resolveType(subquery, { ...context, filters })
        return modify ? modify(subquery, context) : subquery
      },
    })
    return transformField(query, context, transform)
  }
}
