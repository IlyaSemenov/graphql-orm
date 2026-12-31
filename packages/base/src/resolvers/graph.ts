import type { GraphQLResolveInfo, GraphQLSchema } from "graphql"

import type { FilterConfig } from "../filter"
import type { OrmAdapter, OrmTypes } from "../orm/orm"
import type { Paginator } from "../paginators/base"

import { parseSelection } from "./parse-selection"
import type { ResolveTree } from "./resolve-tree"
import { findSubtree, getPageNodeTree, getSelectionType } from "./resolve-tree"
import type { TableResolver, TableResolverOptions } from "./table"

/** Defaults of a graph for the resolvers of its types, whose own options take precedence. */
export type GraphResolverOptions<Orm extends OrmTypes, Context> = Pick<
  TableResolverOptions<Orm, Context>,
  "allowAllFields" | "allowAllFilters" | "restrictFilters"
>

/** Options for resolving a GraphQL request with a graph. */
export interface GraphResolveOptions<
  Context,
  Path extends string[] | undefined = string[] | undefined,
> {
  info: GraphQLResolveInfo
  context: Context
  filters?: FilterConfig
  /** Subfield path if not resolving root query, e.g.: ['user'] */
  path?: Path
}

export type GraphResolveContext<Context> = Omit<GraphResolveOptions<Context>, "info"> & {
  tree: ResolveTree
  schema: GraphQLSchema
}

export class GraphResolver<Orm extends OrmTypes, Context> {
  constructor(
    readonly orm: OrmAdapter<Orm>,
    readonly typeResolvers: Record<string, TableResolver<Orm, Context>>,
    readonly options: GraphResolverOptions<Orm, Context> = {},
  ) {}

  resolve<T>(query: Orm["Query"], options: GraphResolveOptions<Context, undefined>): Promise<T>
  resolve<T>(query: Orm["Query"], options: GraphResolveOptions<Context>): Promise<T | undefined>
  resolve<T>(
    query: Orm["Query"],
    { info, path, ...context }: GraphResolveOptions<Context>,
  ): Promise<T | undefined> {
    const tree = findSubtree(this._getResolveTree(info), path)
    return tree
      ? this._resolveType(query, { ...context, schema: info.schema, tree })
      : Promise.resolve(undefined)
  }

  resolvePage(
    query: Orm["Query"],
    paginator: Paginator<Orm, Context>,
    { info, path, ...context }: GraphResolveOptions<Context>,
  ) {
    if (path) {
      throw new Error("Paginating under non-root path not yet supported.")
    }
    const tree = this._getResolveTree(info)
    return this._resolvePage(query, paginator, { ...context, schema: info.schema, tree })
  }

  _getResolveTree(info: GraphQLResolveInfo) {
    return parseSelection(info)
  }

  _resolveType(query: Orm["Query"], context: GraphResolveContext<Context>): Orm["Query"] {
    const { tree } = context
    const type = getSelectionType(tree)
    const typeResolver = this.typeResolvers[type]
    if (!typeResolver) {
      throw new Error(`Resolver not found for type ${type}.`)
    }
    return typeResolver.resolve(query, {
      ...context,
      graph: this,
      type,
    })
  }

  _resolvePage(
    query: Orm["Query"],
    paginator: Paginator<Orm, Context>,
    context: GraphResolveContext<Context>,
  ) {
    const tree = getPageNodeTree(context.tree, paginator.path, context.schema)
    query = this._resolveType(query, { ...context, tree })
    return paginator.paginate(query, {
      ...context,
      graph: this,
    })
  }
}

/**
 * The graph that callbacks of resolvers and paginators receive.
 * Its methods check the GraphQL context, while its `typeResolvers` omit the context that each of them requires.
 */
// See contributing/decisions/resolving/context-binding.md for the reason.
export type CallbackGraph<Orm extends OrmTypes, Context> = Omit<
  GraphResolver<Orm, Context>,
  "typeResolvers"
> & { readonly typeResolvers: GraphResolver<Orm, any>["typeResolvers"] }
