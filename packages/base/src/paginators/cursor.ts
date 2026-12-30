import type { OrmAdapter, SortOrder } from "../orm/orm"
import type { ResolveTree } from "../resolvers/resolve-tree"

import type { Paginator } from "./base"

/** Page size of a paginator without `take`, unless `maxTake` is smaller. */
const defaultPageSize = 10

/** Creates a paginator that continues each page from the cursor of the previous one. */
export function defineCursorPaginator(options: Partial<CursorPaginatorOptions> = {}) {
  return new CursorPaginator(options)
}

/** The order and the page size of a cursor paginator. */
export interface CursorPaginatorOptions {
  /** Fields that order the rows, with `-` before a field for descending order; the order of the query by default. */
  fields?: string[]
  /** Page size when the client does not pass `take`; by default, 10 or `maxTake`, whichever is smaller. */
  take?: number
  /** Largest `take` that the client can pass; a larger one is an error. There is no limit by default. */
  maxTake?: number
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

  readonly maxPageSize?: number

  readonly fields?: SortOrder[]

  constructor(options: CursorPaginatorOptions = {}) {
    const { maxTake } = options
    if (maxTake !== undefined) {
      checkPageSize("maxTake", maxTake)
    }
    this.maxPageSize = maxTake
    this.pageSize = options.take ?? Math.min(defaultPageSize, maxTake ?? defaultPageSize)
    checkPageSize("take", this.pageSize, maxTake)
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

    // A client can pass `null` for the default size.
    const pageSize = (args.take as number | null | undefined) ?? this.pageSize
    checkPageSize("take", pageSize, this.maxPageSize)
    const cursor = args.cursor as string | undefined

    const prepared = orm.prepareCursorPagination(query, {
      cursor,
      fields: this.fields,
      limit: pageSize,
    })
    return orm.setQueryPageResult(prepared.query, prepared.getPage)
  }
}

/**
 * Throws an error if a page size, called `name` in the message, is not a positive integer or exceeds the maximum.
 * A page without rows has no row to continue from, and SQLite reads a negative limit as no limit.
 * See contributing/decisions/resolving/page-size-limit.md for the alternatives to the error and to the optional maximum.
 */
function checkPageSize(name: string, size: number, maxSize = Infinity): void {
  if (!Number.isSafeInteger(size) || size < 1) {
    throw new RangeError(`${name} must be a positive integer.`)
  }
  if (size > maxSize) {
    throw new RangeError(`${name} must not exceed ${maxSize}.`)
  }
}
