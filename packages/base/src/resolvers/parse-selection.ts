import type { GraphQLCompositeType, GraphQLResolveInfo, SelectionNode } from "graphql"
import {
  getDirectiveValues,
  getNamedType,
  GraphQLIncludeDirective,
  GraphQLSkipDirective,
  isCompositeType,
  isUnionType,
  Kind,
} from "graphql"
// GraphQL.js 16.0 exports this helper only from its execution module.
import { getArgumentValues } from "graphql/execution/values.js"

import type { ResolveTree } from "./resolve-tree"

/** The own entry for a GraphQL name, created if missing even when the dictionary inherits a property with that name. */
function getOrCreateEntry<T>(entries: Record<string, T>, key: string, create: () => T): T {
  if (!Object.prototype.hasOwnProperty.call(entries, key)) {
    // Define an own property even for the legal response alias __proto__.
    Object.defineProperty(entries, key, {
      value: create(),
      enumerable: true,
      writable: true,
      configurable: true,
    })
  }
  return entries[key]!
}

/** The selection tree of the current field, merged from its field nodes and fragments. */
export function parseSelection(info: GraphQLResolveInfo): ResolveTree {
  const root: ResolveTree["fieldsByTypeName"] = {}
  // A named fragment contributes once per destination, including when spreads reach it through different fragments.
  const visited = new WeakMap<ResolveTree["fieldsByTypeName"], Set<string>>()

  function collect(
    selections: readonly SelectionNode[],
    parent: GraphQLCompositeType,
    destination: ResolveTree["fieldsByTypeName"],
  ) {
    const fields = getOrCreateEntry(destination, parent.name, () => ({}))
    for (const node of selections) {
      if (
        node.directives?.length &&
        (getDirectiveValues(GraphQLSkipDirective, node, info.variableValues)?.if === true ||
          getDirectiveValues(GraphQLIncludeDirective, node, info.variableValues)?.if === false)
      ) {
        continue
      }

      if (node.kind === Kind.FIELD) {
        // Introspection fields have no ORM mapping.
        const definition = !isUnionType(parent) && parent.getFields()[node.name.value]
        if (!definition) continue
        const name = node.name.value
        const alias = node.alias?.value ?? name
        const tree = getOrCreateEntry<ResolveTree>(fields, alias, () => ({
          name,
          alias,
          args: getArgumentValues(definition, node, info.variableValues) as ResolveTree["args"],
          fieldsByTypeName: {},
        }))
        tree.fieldNodes = [...(tree.fieldNodes ?? []), node]
        const type = getNamedType(definition.type)
        if (isCompositeType(type)) {
          // Even an empty selection identifies the row type whose modifiers must run.
          collect(node.selectionSet?.selections ?? [], type, tree.fieldsByTypeName)
        }
      } else {
        let fragment
        if (node.kind === Kind.FRAGMENT_SPREAD) {
          const name = node.name.value
          let names = visited.get(destination)
          if (!names) {
            names = new Set()
            visited.set(destination, names)
          }
          if (names.has(name)) continue
          names.add(name)
          fragment = info.fragments[name]!
        } else {
          fragment = node
        }
        const type = fragment.typeCondition
          ? info.schema.getType(fragment.typeCondition.name.value)
          : parent
        if (isCompositeType(type)) collect(fragment.selectionSet.selections, type, destination)
      }
    }
  }

  collect(info.fieldNodes, info.parentType, root)
  // GraphQL groups the resolver's field nodes under one response name.
  return root[info.parentType.name]![info.path.key]!
}
