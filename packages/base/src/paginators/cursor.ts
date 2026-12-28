import type { OrmAdapter, SortOrder } from "../orm/orm"
import type { ResolveTree } from "../resolvers/resolve-tree"

import type { Paginator } from "./base"

export function defineCursorPaginator(options: Partial<CursorPaginatorOptions> = {}) {
  return new CursorPaginator(options)
}

export interface CursorPaginatorOptions {
  fields?: string[]
  take?: number
}

export interface CursorPaginatorArgs {
  cursor?: string
  take?: number
}

export interface CursorPaginatorPage<M> {
  nodes: M[]
  cursor?: string
}

class CursorPaginator implements Paginator<any, any> {
  readonly path = ["nodes"]

  readonly pageSize: number

  readonly fields?: SortOrder[]

  constructor(options: CursorPaginatorOptions = {}) {
    this.pageSize = options.take ?? 10
    this.fields = options.fields?.map(field => {
      if (field.startsWith("-")) {
        return { field: field.slice(1), dir: "DESC" }
      } else {
        return { field, dir: "ASC" }
      }
    })
  }

  // The parameter accepts any `PaginateContext`, but does not name the GraphQL context.
  // Otherwise TypeScript would infer the context type of `r.page` from this method, as `unknown`, rather than from the graph.
  // Keep this type inline so consumers can emit declarations for exported cursor paginators without importing a private type.
  paginate(
    query: any,
    context: {
      graph: { orm: OrmAdapter<any>; [key: string]: any }
      tree: ResolveTree
      [key: string]: any
    },
  ): any {
    const { orm } = context.graph
    const { args } = context.tree

    const pageSize = (args.take as number | undefined) ?? this.pageSize
    const cursor = args.cursor as string | undefined

    const prepared = orm.prepareCursorPagination(query, {
      cursor,
      fields: this.fields,
      limit: pageSize,
    })
    return orm.setQueryPageResult(prepared.query, prepared.getPage)
  }
}
