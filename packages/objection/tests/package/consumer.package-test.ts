// Checks the packed package as a consumer project installs it; the `test:package` script builds it first.

import { join } from "node:path"

import { testPackageConsumer } from "../../../base/tests/package-consumer"

testPackageConsumer({
  fixtures: join(import.meta.dirname, "fixtures"),
  dependencies: { knex: "knex", sqlite3: "sqlite3" },
  checkOptions: {
    // Objection.js loads the types of Node.js, which have an error with `exactOptionalPropertyTypes`.
    ignoreDependencyErrors: ["@types/node"],
  },
})
