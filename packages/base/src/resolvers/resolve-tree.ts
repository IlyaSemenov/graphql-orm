import type { FieldNode, GraphQLSchema } from "graphql"
import { getNamedType, isInterfaceType, isObjectType, isRequiredArgument, Kind } from "graphql"
// GraphQL.js 16.0 exports this helper only from its execution module.
import { getArgumentValues } from "graphql/execution/values.js"

import { isSameValue } from "../utils/is-same-value"

/** A selected field with its coerced arguments. */
export interface ResolveTree {
  name: string
  alias: string
  args: Record<string, Record<string, any> | string | number | boolean | undefined | null>
  /** The GraphQL nodes that select the field; the graph sets them when it parses a query. */
  fieldNodes?: FieldNode[]
  /**
   * Child fields by type and response name.
   * Selections under different aliases can use the same response name for different child fields.
   * In that case, look up each child by its `name` among the values.
   */
  fieldsByTypeName: Record<string, Record<string, ResolveTree>>
  /** The `filter` argument of the page that holds the selected nodes. */
  pageFilter?: ResolveTree["args"][string]
}

/** The GraphQL type of a selection, which the resolver treats as a single object type at each level. */
export function getSelectionType(tree: ResolveTree): string {
  return Object.keys(tree.fieldsByTypeName)[0]!
}

/**
 * The selected fields of a type.
 * Selections of one field under several aliases are merged when their arguments are the same, since they need the same data.
 */
export function getSelectedFields(tree: ResolveTree): ResolveTree[] {
  const selectedFields: ResolveTree[] = []
  for (const selection of Object.values(tree.fieldsByTypeName[getSelectionType(tree)] ?? {})) {
    const index = selectedFields.findIndex(other => isSameField(other, selection))
    if (index === -1) {
      selectedFields.push(selection)
    } else {
      selectedFields[index] = mergeSelections(selectedFields[index]!, selection)
    }
  }
  return selectedFields
}

/** Tells whether two selections need the same data: the same field with the same arguments. */
function isSameField(selection1: ResolveTree, selection2: ResolveTree): boolean {
  return selection1.name === selection2.name && isSameValue(selection1.args, selection2.args)
}

/** Merges the child fields of two selections of the same field, with the arguments of the first one. */
export function mergeSelections(selection1: ResolveTree, selection2: ResolveTree): ResolveTree {
  const types = new Map(
    Object.entries(selection1.fieldsByTypeName).map(([type, fields]) => [
      type,
      new Map(Object.entries(fields)),
    ]),
  )
  for (const [type, fields] of Object.entries(selection2.fieldsByTypeName)) {
    const mergedFields = types.get(type) ?? new Map<string, ResolveTree>()
    types.set(type, mergedFields)
    for (const field of Object.values(fields)) {
      // Under different aliases of the parent, one response name can stand for different fields.
      // A colon keeps the other keys different from every GraphQL name.
      let key = field.alias
      let other = mergedFields.get(key)
      for (let number = 2; other && !isSameField(other, field); number++) {
        key = `${field.alias}:${number}`
        other = mergedFields.get(key)
      }
      mergedFields.set(key, other ? mergeSelections(other, field) : field)
    }
  }
  return {
    ...selection1,
    fieldNodes: [...(selection1.fieldNodes ?? []), ...(selection2.fieldNodes ?? [])],
    fieldsByTypeName: Object.fromEntries(
      Array.from(types, ([type, fields]) => [type, Object.fromEntries(fields)]),
    ),
  }
}

/** The selection of a field under any aliases, or undefined if the client omitted it. */
function findSelectedField(tree: ResolveTree, field: string): ResolveTree | undefined {
  const [selected, other] = getSelectedFields(tree).filter(({ name }) => name === field)
  if (other) {
    throw new Error(
      `Selecting ${getSelectionType(tree)}.${field} several times with different arguments is not supported.`,
    )
  }
  return selected
}

/** The requested subtree at a path of GraphQL fields, or undefined if the client omitted it. */
export function findSubtree(tree: ResolveTree, path: string[] = []): ResolveTree | undefined {
  for (const field of path) {
    const selected = findSelectedField(tree, field)
    if (!selected) return undefined
    tree = selected
  }
  return tree
}

/** The node selection and page filter for the row resolver, even when the client requests only page metadata. */
export function getPageNodeTree(
  pageTree: ResolveTree,
  path: string[],
  schema: GraphQLSchema,
): ResolveTree {
  let tree = pageTree
  for (const field of path) {
    tree =
      findSelectedField(tree, field) ??
      createEmptyFieldSelection(schema, getSelectionType(tree), field)
  }
  // Without a path, the page is the node selection itself.
  return tree === pageTree ? tree : { ...tree, pageFilter: pageTree.args.filter }
}

/** Build an empty selection of the declared field type so its row restrictions still apply to cursor-only pages. */
function createEmptyFieldSelection(
  schema: GraphQLSchema,
  type: string,
  field: string,
): ResolveTree {
  const parent = schema.getType(type)
  const definition = (isObjectType(parent) || isInterfaceType(parent)) && parent.getFields()[field]
  if (!definition) {
    throw new Error(`Unknown pagination field ${type}.${field}.`)
  }
  // Coercion rejects missing required arguments, so only optional arguments supply defaults for an omitted page field.
  const optionalDefinition = Object.create(definition, {
    args: { value: definition.args.filter(arg => !isRequiredArgument(arg)) },
  })
  return {
    name: field,
    alias: field,
    args: getArgumentValues(optionalDefinition, {
      kind: Kind.FIELD,
      name: { kind: Kind.NAME, value: field },
    }) as ResolveTree["args"],
    fieldsByTypeName: { [getNamedType(definition.type).name]: {} },
  }
}
