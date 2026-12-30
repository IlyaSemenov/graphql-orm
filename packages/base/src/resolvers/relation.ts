import type { FilterConfig } from "../filter"
import type { OrmTypes } from "../orm/orm"

import type { FieldResolver, FieldResolverOptions } from "./field"
import { createFieldResolver, parseFieldOptions } from "./field"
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

  return createFieldResolver({
    kind: "relation",
    load(query, context, as) {
      const { graph, field } = context
      return graph.orm.selectRelation(query, {
        relation: tableField || field,
        as,
        modify(subquery) {
          subquery = graph._resolveType(subquery, { ...context, filters })
          return modify ? modify(subquery, context) : subquery
        },
      })
    },
    transform,
  })
}
