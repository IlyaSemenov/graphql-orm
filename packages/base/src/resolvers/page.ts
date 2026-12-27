import type { OrmTypes } from "../orm/orm"
import type { Paginator } from "../paginators/base"

import type { FieldResolver } from "./field"
import { parseFieldOptions, transformField } from "./field"
import type { RelationResolverOptions } from "./relation"

// A registered symbol, so that the CommonJS and ES module builds of a package recognize the resolvers of each other.
const pageResolverMark = Symbol.for("graphql-orm.pageResolver")

/** Tells whether a field resolver comes from `definePageResolver`; a function that wraps such a resolver does not count. */
export function isPageResolver(resolver: FieldResolver<any, any>): boolean {
  return pageResolverMark in resolver
}

export function definePageResolver<Orm extends OrmTypes, Context>(
  paginator: Paginator<Orm, Context>,
  options: RelationResolverOptions<Orm, Context> = {},
): FieldResolver<Orm, Context> {
  const { tableField, filters, modify, transform } = parseFieldOptions(options)

  const resolver: FieldResolver<Orm, Context> = (query, context) => {
    const { graph, field } = context
    query = graph.orm.selectPaginatedRelation(query, {
      relation: tableField || field,
      as: field,
      modify(subquery) {
        subquery = modify ? modify(subquery, context) : subquery
        return graph._resolvePage(subquery, paginator, { ...context, filters })
      },
    })
    return transformField(query, context, transform)
  }
  return Object.defineProperty(resolver, pageResolverMark, { value: true })
}
