// Checks the packed package as a consumer project installs it; the `test:package` script builds it first.

import { join } from "node:path"

import { testPackageConsumer } from "../../../base/tests/package-consumer"

testPackageConsumer({
  packageRoot: join(import.meta.dir, "../.."),
  fixtures: join(import.meta.dir, "fixtures"),
  install: ["knex", "sqlite3"],
  output: { data: { users: [{ id: 1, name: "ALICE" }] } },
})
