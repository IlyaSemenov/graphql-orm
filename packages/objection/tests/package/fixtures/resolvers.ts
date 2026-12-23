// Exports a resolver of every kind, so that the declarations of this module must name the types of the package.

import type { GraphQLResolveInfo } from "graphql"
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
export const upperCase = r.field({ transform: (value: string) => value.toUpperCase() })
export const user = r.model(UserModel, { fields: { id: true, name: upperCase } })
export const graph = r.graph({ User: user })

export function resolveUsers(context: unknown, info: GraphQLResolveInfo) {
  return graph.resolve(UserModel.query(), { context, info })
}
