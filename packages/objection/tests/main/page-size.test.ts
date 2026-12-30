import { Model } from "objection"
import * as r from "objection-graphql-resolver"

import { testPageSize } from "../../../base/tests/page-size"
import { setupDb } from "../setup/db"

class UserModel extends Model {
  static tableName = "user"

  static get relationMappings() {
    return {
      posts: {
        relation: Model.HasManyRelation,
        modelClass: PostModel,
        join: { from: "user.id", to: "post.author_id" },
      },
    }
  }
}

class PostModel extends Model {
  static tableName = "post"
}

const knex = await setupDb()
await knex.schema.createTable("user", table => {
  table.integer("id").primary()
})
await knex.schema.createTable("post", table => {
  table.integer("id").primary()
  table.integer("author_id").notNullable()
})
await knex("user").insert({ id: 1 })
await knex("post").insert(
  Array.from({ length: 12 }, (_, index) => ({ id: index + 1, author_id: 1 })),
)

testPageSize(options => {
  const paginator = r.cursor({ fields: ["id"], ...options })
  const graph = r.graph({
    User: r.model(UserModel, { fields: { id: true, posts: r.page(paginator) } }),
    Post: r.model(PostModel),
  })
  return {
    posts: info => graph.resolvePage(PostModel.query(), paginator, { context: undefined, info }),
    user: info => graph.resolve(UserModel.query().findById(1), { context: undefined, info }),
  }
})
