import type { OrmAdapter } from "../orm/orm"
import type { Paginator } from "../paginators/base"

import type { FieldResolver } from "./field"
import { parseFieldOptions } from "./field"
import type { RelationResolverOptions } from "./relation"

export function definePageResolver<Orm extends OrmAdapter, Context>(
  paginator: Paginator<Orm, Context>,
  options: RelationResolverOptions<Orm, Context> = {},
): FieldResolver<Orm, Context> {
  const { tableField, modify } = parseFieldOptions(options)

  return function resolve(query, context) {
    const { graph, field } = context
    return graph.orm.selectPaginatedRelation(query, {
      relation: tableField || field,
      as: field,
      modify(subquery) {
        subquery = modify ? modify(subquery, context) : subquery
        return graph._resolvePage(subquery, paginator, context)
      },
    })
  }
}
