// Checks the packed package as a consumer project installs it; the `test:package` script builds it first.

import { join } from "node:path"

import { testPackageConsumer } from "../../../base/tests/package-consumer"

testPackageConsumer({
  fixtures: join(import.meta.dirname, "fixtures"),
  dependencies: { postgres: "postgres" },
  checkOptions: {
    // The column types of Orchid ORM do not fit its own table type with this option.
    compilerOptions: { exactOptionalPropertyTypes: false },
    ignoreDependencyErrors: ["pqb", "postgres"],
  },
})
