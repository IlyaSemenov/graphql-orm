import { afterAll } from "bun:test"

import type { Knex as KnexInstance } from "knex"
import Knex from "knex"
import { Model } from "objection"

export async function setupDb() {
  const knex = Knex({
    client: "sqlite3",
    connection: ":memory:",
    useNullAsDefault: true,
  })
  afterAll(() => knex.destroy())
  Model.knex(knex)
  return knex
}

/** Returns the SQL of the queries that run during the callback. */
export async function recordQueries(knex: KnexInstance, callback: () => Promise<unknown>) {
  const queries: string[] = []
  const onQuery = ({ sql }: { sql: string }) => {
    queries.push(sql)
  }
  knex.on("query", onQuery)
  try {
    await callback()
  } finally {
    knex.off("query", onQuery)
  }
  return queries
}
