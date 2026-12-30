// Fields that the client selects under several aliases with different arguments.
// The default resolver of GraphQL.js reads the property named after the field for every alias, and calls it when it is a function.
// When the selections have different values, the graph therefore puts a function that chooses between them under the name of the field.
// See contributing/decisions/resolving/values-of-repeated-fields.md.

import type { FieldNode, GraphQLResolveInfo } from "graphql"

import type { OrmTypes } from "../orm/orm"
import { getOwnValue } from "../utils/get-own-value"
import { isSameValue } from "../utils/is-same-value"
import { runAfterQuery } from "../utils/run-after"

import type { FieldResolver, FieldResolverParts } from "./field"
import type { ResolveTree } from "./resolve-tree"
import { mergeSelections } from "./resolve-tree"
import type { TableResolveContext } from "./table"

/** A field with several selections that have different arguments. */
export interface RepeatedField<Orm extends OrmTypes, Context> {
  field: string
  selections: ResolveTree[]
  resolver: FieldResolver<Orm, Context>
  /** The parts of the resolver, if this package created it. */
  parts?: FieldResolverParts<Orm, Context>
}

/** The values of the selections of a field while their transforms run. */
interface TransformState {
  values: unknown[]
  pendingCount: number
}

/** Finds the fields that have several selections, by their names. */
export function findRepeatedFields<Orm extends OrmTypes, Context>(
  selectedFields: (Pick<RepeatedField<Orm, Context>, "field" | "resolver" | "parts"> & {
    subtree: ResolveTree
  })[],
): Map<string, RepeatedField<Orm, Context>> {
  const fields = new Map<string, RepeatedField<Orm, Context>>()
  for (const { field, subtree, resolver, parts } of selectedFields) {
    const other = fields.get(field)
    if (other) {
      other.selections.push(subtree)
    } else {
      fields.set(field, {
        field,
        selections: [subtree],
        resolver,
        parts,
      })
    }
  }
  return new Map(Array.from(fields).filter(([, { selections }]) => selections.length > 1))
}

// GraphQL reserves names that start with two underscores, so no field has the keys below.

/** The key under which the query loads one of the selections of a relation. */
function getSelectionKey(field: string, index: number): string {
  return `__${index + 1}_${field}`
}

/** The key under which an object holds the state of the transforms of its field. */
function getStateKey(field: string): string {
  return `__${field}`
}

/**
 * Stores the state that the transforms of a field share in its object.
 * A hook of the application can replace the object with a copy between the transforms, so the object holds a function that returns the state: `$clone` of Objection keeps the function and would copy the state itself.
 */
function initializeTransformState(
  instance: Record<string, unknown>,
  field: string,
  values: unknown[],
) {
  const state: TransformState = { values, pendingCount: values.length }
  instance[getStateKey(field)] = () => state
}

/**
 * Loads each selection of relations and pages, and lets GraphQL read them by the name of the field.
 * Other fields are left to `resolveSelection`.
 * Call it before adding transforms, so that those of other fields never see the relations without the function that tells them apart.
 */
export function loadRepeatedRelations<Orm extends OrmTypes, Context>(
  query: Orm["Query"],
  context: TableResolveContext<Orm, Context>,
  repeatedFields: RepeatedField<Orm, Context>[],
): Orm["Query"] {
  const relations: RepeatedField<Orm, Context>[] = []
  for (const repeatedField of repeatedFields) {
    const { field, selections, parts } = repeatedField
    if (!parts || parts.kind === "field") continue
    selections.forEach((tree, index) => {
      query = parts.load(query, { ...context, field, tree }, getSelectionKey(field, index))
    })
    relations.push(repeatedField)
  }
  if (!relations.length) {
    return query
  }
  return runAfterQuery(context.graph.orm, query, instance => {
    for (const { field, selections, parts } of relations) {
      const values = selections.map((_, index) => {
        const key = getSelectionKey(field, index)
        const value: unknown = instance[key]
        delete instance[key]
        return value
      })
      instance[field] = createSelectionReader(field, selections, values)
      if (parts?.transform) {
        initializeTransformState(instance, field, values)
      }
    }
    return instance
  })
}

/**
 * Adds the transform of one selection of a field.
 * The first selection of a field that `loadRepeatedRelations` has not loaded also loads it.
 * Objection runs the transforms in the order of the calls.
 */
export function resolveSelection<Orm extends OrmTypes, Context>(
  query: Orm["Query"],
  context: TableResolveContext<Orm, Context>,
  repeatedField: RepeatedField<Orm, Context>,
  tree: ResolveTree,
): Orm["Query"] {
  const { field, selections, resolver, parts } = repeatedField
  const isRelation = parts !== undefined && parts.kind !== "field"
  if (!isRelation && tree === selections[0]) {
    // The resolver of the application selects the value under the name of the field, so there can be only one.
    const sharedContext = {
      ...context,
      field,
      tree: mergeSelectionsRejectingArguments(context.type, selections),
    }
    query = parts ? parts.load(query, sharedContext, field) : resolver(query, sharedContext)
    if (parts?.transform) {
      query = runAfterQuery(context.graph.orm, query, instance => {
        initializeTransformState(
          instance,
          field,
          selections.map(() => instance[field] as unknown),
        )
        return instance
      })
    }
  }
  return parts?.transform
    ? transformSelection(query, context, repeatedField, tree, parts.transform)
    : query
}

/** Transforms the value of one selection, and lets GraphQL read the values by the name of the field after the last of them. */
function transformSelection<Orm extends OrmTypes, Context>(
  query: Orm["Query"],
  context: TableResolveContext<Orm, Context>,
  { field, selections, parts }: RepeatedField<Orm, Context>,
  tree: ResolveTree,
  transform: NonNullable<FieldResolverParts<Orm, Context>["transform"]>,
): Orm["Query"] {
  const index = selections.indexOf(tree)
  const stateKey = getStateKey(field)
  return runAfterQuery(context.graph.orm, query, async instance => {
    const state: TransformState = instance[stateKey]()
    const { values } = state
    values[index] = await transform(values[index], instance, { ...context, field, tree })
    state.pendingCount--
    if (!state.pendingCount) {
      delete instance[stateKey]
      if (parts?.kind === "field") {
        // Resolvers of an application can combine a value that does not depend on the arguments with them, so keep it plain.
        // Only identical values are interchangeable: equal objects can differ in private data, and reading their properties can have effects.
        instance[field] = values.every(value => Object.is(value, values[0]))
          ? values[0]
          : createSelectionReader(field, selections, values)
      }
    }
    return instance
  })
}

/**
 * Creates the function that the default resolver of GraphQL.js calls to get the value of a selection.
 * It reads `values` when called, after the transforms have replaced them.
 */
function createSelectionReader(
  field: string,
  selections: ResolveTree[],
  values: readonly unknown[],
) {
  const readSelection = (_args: unknown, _context: unknown, info?: GraphQLResolveInfo) => {
    // Not by the arguments: the resolvers of an application can change them before calling the default one.
    // Not by the response name: selections of a parent under several aliases share this object, and can use one name for different arguments.
    const node: FieldNode | undefined = info?.fieldNodes[0]
    const index = selections.findIndex(({ fieldNodes }) => node && fieldNodes?.includes(node))
    if (index === -1) {
      throw new Error(`Cannot tell which selection of field "${field}" to read.`)
    }
    return values[index]
  }
  return new Proxy(readSelection, {
    // Code that expects the value itself would otherwise silently get properties of the function, such as `length`.
    get(target, property) {
      // `JSON.stringify` reads `toJSON`, and skips functions.
      if (typeof property === "string" && property !== "toJSON") {
        throw new Error(
          `Field "${field}" has no single value, because the query selects it several times with different arguments. Use defaultFieldResolver of GraphQL.js in your GraphQL resolver.`,
        )
      }
      return Reflect.get(target, property) as unknown
    },
  })
}

/**
 * Merges selections of a field whose resolver runs once for all of them.
 * Its result is right for all of them only if it does not depend on the arguments that differ, so reading any of these throws an error.
 */
function mergeSelectionsRejectingArguments(type: string, selections: ResolveTree[]): ResolveTree {
  const tree = selections.reduce(mergeSelections)
  const { args } = tree
  const names = new Set(selections.flatMap(selection => Object.keys(selection.args)))
  const differentNames = new Set<string | symbol>(
    Array.from(names).filter(
      name =>
        !selections.every(selection =>
          isSameValue(getOwnValue(selection.args, name), getOwnValue(args, name)),
        ),
    ),
  )
  const rejectArguments = () => {
    throw new Error(
      `Selecting ${type}.${tree.name} several times with different arguments is not supported, because its resolver selects a single value using the arguments.`,
    )
  }
  const checkName = (name: string | symbol) => {
    if (differentNames.has(name)) rejectArguments()
  }
  return {
    ...tree,
    args: new Proxy(args, {
      get(target, name) {
        checkName(name)
        return Reflect.get(target, name) as unknown
      },
      has(target, name) {
        checkName(name)
        return Reflect.has(target, name)
      },
      getOwnPropertyDescriptor(target, name) {
        checkName(name)
        return Reflect.getOwnPropertyDescriptor(target, name)
      },
      // The list would lack the names that only other selections have.
      ownKeys: rejectArguments as () => never,
    }),
  }
}
