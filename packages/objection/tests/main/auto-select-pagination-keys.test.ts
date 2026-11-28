import { expect, test } from "bun:test"

import gql from "graphql-tag"
import { Model } from "objection"
import * as r from "objection-graphql-resolver"

import type { Resolvers } from "../setup"
import { setup } from "../setup"

class BookModel extends Model {
  static tableName = "book"

  declare id?: number
  declare title?: string
  declare author?: string
}

const schema = gql`
  type Book {
    id: Int!
    title: String!
    author: String!
  }

  type BookPage {
    nodes: [Book!]!
    cursor: String
  }

  type Query {
    books: BookPage!
  }
`

const graph = r.graph({
  Book: r.model(BookModel),
})

const resolvers: Resolvers = {
  Query: {
    books: (_parent, _args, context, info) =>
      graph.resolvePage(BookModel.query(), r.cursor({ fields: ["author", "id"], take: 1 }), {
        context,
        info,
      }),
  },
}

const { client, knex } = await setup({ typeDefs: schema, resolvers })

await knex.schema.createTable("book", book => {
  book.increments("id").notNullable().primary()
  book.string("title").notNullable()
  book.string("author").notNullable()
})

test("auto select pagination key", async () => {
  await BookModel.query().insertGraph([
    { title: "1984", author: "George Orwell" },
    { title: "Tom Sawyer", author: "Mark Twain" },
  ])

  expect(
    await client.request(gql`
      {
        books {
          nodes {
            title
          }
        }
      }
    `),
    "pagination works without selecting author explicitly",
  ).toEqual({
    books: {
      nodes: [{ title: "1984" }],
    },
  })
})
