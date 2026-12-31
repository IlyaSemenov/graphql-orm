import type { FilterModifier, FilterValue } from "../filter"
import { applyFilter } from "../filter"
import type { OrmAdapter, OrmTypes } from "../orm/orm"
import { getOwnValue } from "../utils/get-own-value"
import { runAfterQuery } from "../utils/run-after"

import type { FieldResolver } from "./field"
import { defineFieldResolver, getFieldResolverParts } from "./field"
import type { CallbackGraph, GraphResolveContext } from "./graph"
import { defineRelationResolver } from "./relation"
import { findRepeatedFields, loadRepeatedRelations, resolveSelection } from "./repeated-fields"
import { getSelectedFields } from "./resolve-tree"

/** Options for resolving a GraphQL type from a table. */
export interface TableResolverOptions<Orm extends OrmTypes, Context> {
  /** allow to resolve all table fields without explicitly listing them */
  allowAllFields?: boolean
  /** enable filters wherever the graph loads the type */
  allowAllFilters?: boolean
  /**
   * Accept in filters only the `fields` that return a column unchanged, `modifiers`, and `extraFilterColumns`.
   * Filters still accept every column if the type resolves all fields: without `fields` or with `allowAllFields`.
   * It does not enable filters.
   */
  restrictFilters?: boolean
  /** Names of columns that restricted filters accept too, such as of a column that no field exposes or that a field exposes under another name. */
  extraFilterColumns?: readonly string[]
  fields?: Record<string, SimpleFieldResolver<Orm, Context>>
  modifiers?: Record<string, TableFilterModifier<Orm, Context>>
  modify?: TableResolveModifier<Orm, Context>
  /** Post-process a loaded object. Filters still match the values that it hides. */
  transform?(instance: any, context: TableResolveContext<Orm, Context>): void | PromiseLike<void>
}

/** A same-name mapping, a source field name, or a custom resolver for a GraphQL field. */
export type SimpleFieldResolver<Orm extends OrmTypes, Context, Source extends string = string> =
  | true
  | Source
  | FieldResolver<Orm, Context>

export type TableResolveModifier<Orm extends OrmTypes, Context> = (
  query: Orm["Query"],
  context: TableResolveContext<Orm, Context>,
) => Orm["Query"]

/** The context passed to table resolver callbacks. */
export interface TableResolveContext<
  Orm extends OrmTypes,
  Context,
> extends GraphResolveContext<Context> {
  graph: CallbackGraph<Orm, Context>
  /** GraphQL type */
  type: string
}

/** A callback that applies a named GraphQL filter to a table query. */
export type TableFilterModifier<Orm extends OrmTypes, Context> = FilterModifier<
  Orm,
  TableResolveContext<Orm, Context>
>

/** Resolves a GraphQL type from a table or a model. */
// `in` declares contravariance, which TypeScript 7 does not infer here: a resolver must accept every context that the graph supplies.
export class TableResolver<Orm extends OrmTypes, in Context> {
  // Introspection results
  readonly relations: Set<string>
  readonly virtualFields: Set<string>
  readonly modifiers?: Record<string, TableFilterModifier<Orm, Context>>

  readonly tableFieldResolvers?: Record<string, FieldResolver<Orm, Context>>
  /** The columns of `fields` and `extraFilterColumns` by the names that clients use for them under `restrictFilters`. */
  readonly filterSources = new Map<string, string>()

  constructor(
    readonly orm: OrmAdapter<Orm>,
    readonly table: Orm["Table"],
    readonly options: TableResolverOptions<Orm, Context> = {},
  ) {
    this.relations = new Set(orm.getTableRelations(table))
    this.virtualFields = new Set(orm.getTableVirtualFields(table))
    this.modifiers = { ...orm.getTableModifiers(table), ...options.modifiers }

    // Pre-create field resolvers
    const { fields } = options
    if (fields) {
      this.tableFieldResolvers = Object.keys(fields).reduce<
        Record<string, FieldResolver<Orm, Context>>
      >((resolvers, field) => {
        const r0 = fields[field]
        const r: FieldResolver<Orm, Context> | undefined =
          typeof r0 === "function"
            ? r0
            : r0 === true
              ? this._getDefaultFieldResolver(field)
              : typeof r0 === "string"
                ? this._getDefaultFieldResolver(field, r0)
                : undefined
        if (r === undefined) {
          throw new Error(`Field resolver must be a function, string, or true; found ${typeof r0}.`)
        }
        resolvers[field] = r
        const column = getFieldResolverParts(r)?.getFilterColumn?.(field)
        if (column !== undefined) {
          this.filterSources.set(field, column)
        }
        return resolvers
      }, {})
    }
    // An extra column replaces a renamed field with its name; see contributing/decisions/resolving/filter-keys.md.
    for (const column of options.extraFilterColumns ?? []) {
      this.filterSources.set(column, column)
    }
  }

  /** Modify query to select fields/relations and filter the result set. */
  resolve(query: Orm["Query"], context: TableResolveContext<Orm, Context>) {
    const { modify, transform } = this.options
    const { graph, tree, type, filters } = context

    const queryTable = this.orm.getQueryTable(query)
    const tableName = this.orm.getTableName(this.table)

    if (queryTable !== tableName) {
      throw new Error(
        `Mismatching query table for type ${type}: expected ${tableName}, received ${queryTable}.`,
      )
    }

    const allowAllFields =
      this.options.allowAllFields ?? graph.options.allowAllFields ?? !this.options.fields

    if (!allowAllFields && !this.tableFieldResolvers) {
      throw new Error(
        `Resolver for type ${type} must either allow all fields or specify options.fields.`,
      )
    }

    if (modify) {
      query = modify(query, context)
    }

    const selectedFields = getSelectedFields(tree).map(subtree => {
      const field = subtree.name
      const resolver: FieldResolver<Orm, Context> | undefined =
        getOwnValue(this.tableFieldResolvers, field) ||
        (allowAllFields ? this._getDefaultFieldResolver(field) : undefined)
      if (!resolver) {
        throw new Error(`No field resolver defined for field ${type}.${field}.`)
      }
      return { field, subtree, resolver, parts: getFieldResolverParts(resolver) }
    })
    const repeatedFields = findRepeatedFields(selectedFields)
    // Before all transforms, so that accessing a property of a repeated relation in them, such as `posts.length`, fails whatever the order of the fields.
    query = loadRepeatedRelations(query, context, Array.from(repeatedFields.values()))
    // Objection restores paginated relations in query hooks, which run in the order of their registration.
    // Resolve pages first, so that the transforms of the other fields can read pages with a single selection.
    selectedFields.sort(
      (a, b) => Number(b.parts?.kind === "page") - Number(a.parts?.kind === "page"),
    )
    for (const { field, subtree, resolver } of selectedFields) {
      const repeatedField = repeatedFields.get(field)
      query = repeatedField
        ? resolveSelection(query, context, repeatedField, subtree)
        : resolver(query, { ...context, tree: subtree, field })
    }

    const allowAllFilters = this.options.allowAllFilters ?? graph.options.allowAllFilters
    if (allowAllFilters || filters) {
      // See contributing/decisions/resolving/filter-keys.md.
      const restrictFilters = this.options.restrictFilters ?? graph.options.restrictFilters
      for (const filter of [tree.pageFilter, tree.args.filter]) {
        query = applyFilter<Orm, TableResolveContext<Orm, Context>>(
          graph.orm,
          query,
          filter as FilterValue,
          {
            modifiers: this.modifiers,
            context,
            sources: restrictFilters ? this.filterSources : undefined,
            allowAllColumns: !restrictFilters || allowAllFields,
            type,
          },
        )
      }
    }

    if (transform) {
      query = runAfterQuery(this.orm, query, (instance: any) => {
        return transform(instance, context)
      })
    }

    query = this.orm.preventSelectAll(query)

    return query
  }

  /**
   * Create field resolver which will modify query to resolve GraphQL field.
   */
  _getDefaultFieldResolver(field: string, tableField?: string): FieldResolver<Orm, Context> {
    const tableFieldLookup = tableField || field
    if (
      getOwnValue(this.options.modifiers, tableFieldLookup) ||
      this.virtualFields.has(tableFieldLookup)
    ) {
      // Keep query as is.
      return query => query
    } else if (this.relations.has(tableFieldLookup)) {
      // TODO: pre-create and cache
      return defineRelationResolver({ tableField })
    } else {
      // TODO: create simplified resolver?
      return defineFieldResolver({ tableField })
    }
  }
}
