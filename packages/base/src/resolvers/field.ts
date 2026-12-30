import type { OrmTypes } from "../orm/orm"
import { runAfterQuery } from "../utils/run-after"

import type { TableResolveContext } from "./table"

export interface FieldResolverOptions<Orm extends OrmTypes, Context> {
  /** Table field (if different from GraphQL field) */
  tableField?: string
  /** Legacy alias for `tableField`. */
  modelField?: string
  /** Custom query modifier (if different than simply selecting a field). */
  modify?: FieldResolveModifier<Orm, Context>
  /** Post-process selected value. Return a new value or a promise. */
  transform?(value: any, instance: any, context: FieldResolveContext<Orm, Context>): any
}

export type FieldResolveModifier<Orm extends OrmTypes, Context> = (
  query: Orm["Query"],
  context: FieldResolveContext<Orm, Context>,
) => Orm["Query"]

/** The context passed to field resolver callbacks. */
export interface FieldResolveContext<Orm extends OrmTypes, Context> extends TableResolveContext<
  Orm,
  Context
> {
  /** GraphQL field */
  field: string
}

// That is a coincidence for now.
export type FieldResolver<Orm extends OrmTypes, Context> = FieldResolveModifier<Orm, Context>

export function parseFieldOptions<
  O extends Pick<FieldResolverOptions<any, any>, "modelField" | "tableField">,
>(options: O): Omit<O, "modelField"> {
  const { tableField, modelField } = options
  if (tableField && modelField) {
    throw new Error(`Both tableField and modelField are defined. Use only one of them.`)
  }
  return { ...options, tableField: tableField || modelField }
}

/** The loading and transformation steps of a built-in field resolver. */
export interface FieldResolverParts<Orm extends OrmTypes, Context> {
  kind: "field" | "relation" | "page"
  /** Selects the value under the name `as`, which can differ from the GraphQL field only for relations and pages. */
  load(query: Orm["Query"], context: FieldResolveContext<Orm, Context>, as: string): Orm["Query"]
  transform?: FieldResolverOptions<Orm, Context>["transform"]
  /**
   * Returns the column that clients can filter by under the name of the GraphQL field.
   * Define it only for a field that returns the values of a column unchanged: a filter would reveal those that `transform` hides.
   */
  getFilterColumn?(field: string): string
}

// A registered symbol, so that the CommonJS and ES module builds of a package recognize the resolvers of each other.
const partsKey = Symbol.for("graphql-orm.fieldResolverParts")

/** Creates a resolver that loads the value of the field and then transforms it. */
export function createFieldResolver<Orm extends OrmTypes, Context>(
  parts: FieldResolverParts<Orm, Context>,
): FieldResolver<Orm, Context> {
  const resolver: FieldResolver<Orm, Context> = (query, context) => {
    query = parts.load(query, context, context.field)
    return transformField(query, context, parts.transform)
  }
  return Object.defineProperty(resolver, partsKey, { value: parts })
}

/** The parts of a resolver from `createFieldResolver`, or undefined for any other function, including one that wraps such a resolver. */
export function getFieldResolverParts<Orm extends OrmTypes, Context>(
  resolver: FieldResolver<Orm, Context>,
): FieldResolverParts<Orm, Context> | undefined {
  return (resolver as { [partsKey]?: FieldResolverParts<Orm, Context> })[partsKey]
}

export function defineFieldResolver<Orm extends OrmTypes, Context>(
  options: FieldResolverOptions<Orm, Context> = {},
): FieldResolver<Orm, Context> {
  const { tableField, modify, transform } = parseFieldOptions(options)

  return createFieldResolver({
    kind: "field",
    load(query, context, as) {
      return modify
        ? modify(query, context)
        : context.graph.orm.selectField(query, { field: tableField || context.field, as })
    },
    transform,
    getFilterColumn: modify || transform ? undefined : field => tableField || field,
  })
}

/** Replaces the loaded value of the field with the result of the `transform` option, if there is one. */
function transformField<Orm extends OrmTypes, Context>(
  query: Orm["Query"],
  context: FieldResolveContext<Orm, Context>,
  transform: FieldResolverOptions<Orm, Context>["transform"],
): Orm["Query"] {
  if (!transform) {
    return query
  }
  const { graph, field } = context
  return runAfterQuery(graph.orm, query, async instance => {
    instance[field] = await transform(instance[field], instance, context)
    return instance
  })
}
