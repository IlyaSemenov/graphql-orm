import type { OrmTypes } from "../orm/orm"
import type { Paginator } from "../paginators/base"

import type { FieldResolver } from "./field"
import { createFieldResolver, parseFieldOptions } from "./field"
import type { RelationResolverOptions } from "./relation"

export function definePageResolver<Orm extends OrmTypes, Context>(
  paginator: Paginator<Orm, Context>,
  options: RelationResolverOptions<Orm, Context> = {},
): FieldResolver<Orm, Context> {
  const { tableField, filters, modify, transform } = parseFieldOptions(options)

  return createFieldResolver({
    kind: "page",
    load(query, context, as) {
      const { graph, field } = context
      return graph.orm.selectPaginatedRelation(query, {
        relation: tableField || field,
        as,
        modify(subquery) {
          subquery = modify ? modify(subquery, context) : subquery
          return graph._resolvePage(subquery, paginator, { ...context, filters })
        },
      })
    },
    transform,
  })
}
