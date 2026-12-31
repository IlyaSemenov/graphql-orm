// Exports a resolver of every kind, so that the declarations of this module must name the types of the package.

import type { GraphQLResolveInfo } from "graphql"
import type { AnyQueryBuilder } from "objection"
import { Model } from "objection"
import * as r from "objection-graphql-resolver"

export class UserModel extends Model {
  static tableName = "user"

  declare id: number
  declare name: string
}

export const paginator = r.cursor({ take: 10 })
export const page = r.page(paginator)
export const relation = r.relation({ filters: true })
export const upperCase = r.field({
  transform: (value: string, _user, { tree }) =>
    `${value.toUpperCase()}${String(tree.args.suffix ?? "")}`,
})

/** Calls the shared field resolver with a typed context. */
// Keep this call before the model resolver: earlier type comparisons can hide the error of TypeScript 6 that it checks for.
export const upperCaseOfUser = (
  query: AnyQueryBuilder,
  context: r.FieldResolveContext<r.ObjectionOrmTypes, { userId: number }>,
) => upperCase(query, context)

/** Arguments and selected fields received by the row modifier, keyed by field name. */
export const selections: Record<string, { args: unknown; fields: string[] }> = {}

export const user = r.model(UserModel, {
  fields: { id: true, name: upperCase },
  modify(query, { tree }) {
    selections[tree.name] = { args: tree.args, fields: Object.keys(tree.fieldsByTypeName.User!) }
    return query
  },
})
export const graph = r.graph({ User: user })
export const contextFunctions = r.withContext<{ userId: number }>()
export const { defineModelResolver, createGraphResolver } = contextFunctions

export function resolveUsers(context: unknown, info: GraphQLResolveInfo) {
  return graph.resolve(UserModel.query(), { context, info, filters: true })
}

export function resolveUserPage(context: unknown, info: GraphQLResolveInfo) {
  return graph.resolvePage(UserModel.query().orderBy("id"), paginator, { context, info })
}
