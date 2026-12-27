import type { GraphQLSchema } from "graphql"
import { getNamedType, isInterfaceType, isObjectType, isRequiredArgument, Kind } from "graphql"
// GraphQL.js 16.0 exports this helper only from its execution module.
import { getArgumentValues } from "graphql/execution/values.js"

/** A selected field with its coerced arguments and its child fields keyed by type and response name. */
export interface ResolveTree {
  name: string
  alias: string
  args: Record<string, Record<string, any> | string | number | boolean | undefined | null>
  fieldsByTypeName: Record<string, Record<string, ResolveTree>>
  /** The `filter` argument of the page that holds the selected nodes. */
  pageFilter?: ResolveTree["args"][string]
}

/** The GraphQL type of a selection, which the resolver treats as a single object type at each level. */
export function getSelectionType(tree: ResolveTree): string {
  return Object.keys(tree.fieldsByTypeName)[0]!
}

/** Match both names because another field can use the requested field name as its alias. */
function findSelectedField(tree: ResolveTree, field: string): ResolveTree | undefined {
  const fields = tree.fieldsByTypeName[getSelectionType(tree)]
  if (!fields || !Object.prototype.hasOwnProperty.call(fields, field)) return undefined
  const selected = fields[field]
  return selected?.name === field ? selected : undefined
}

/** The requested subtree at a response path, or undefined if the client omitted it. */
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
    const type = getSelectionType(tree)
    const selected = findSelectedField(tree, field)
    if (selected) {
      tree = selected
    } else {
      // Treating an aliased selection as absent would silently discard the requested node fields.
      const fields = tree.fieldsByTypeName[type]!
      if (Object.values(fields).some(selection => selection.name === field)) {
        throw new Error(`Paginating an aliased field ${type}.${field} is not supported.`)
      }
      tree = createEmptyFieldSelection(schema, type, field)
    }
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
