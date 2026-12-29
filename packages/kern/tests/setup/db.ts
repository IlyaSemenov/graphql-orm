import { afterAll, beforeAll, onTestFinished, test as bunTest } from "bun:test"
import { env } from "node:process"

import { createDatabase } from "kern-orm"
import { postgresJsDriver } from "kern-orm/db/postgres-js"
import { createTestHelpers } from "kern-orm/testing"
import postgres from "postgres"

const statements: string[] = []

/** A database whose queries run only in test transactions. */
export const database = createDatabase({
  driver: postgresJsDriver(postgres(env.DATABASE_URL!)),
  test: true,
  onStatement({ kind, text }) {
    if (kind !== "transaction") {
      statements.push(text)
    }
  },
})

/** Runs `callback` and returns its result with the statements that it ran. */
export async function recordStatements<T>(callback: () => Promise<T>) {
  statements.length = 0
  const result = await callback()
  return { result, statements: [...statements] }
}

const helpers = createTestHelpers(database, {
  before: beforeAll,
  after: afterAll,
  onTestFinished,
})

export const {
  /** Prepares the database for the tests of a file, such as its tables, and rolls the changes back after them. */
  useTestFixture,
  /** Runs a callback in a test transaction, for a test that `test` below does not declare. */
  testTransaction,
} = helpers

/** A test that runs in a transaction of its own. */
export const test = helpers.wrapTest(bunTest)
