// The package test that both public packages share: checks a packed package as a consumer project installs it.
// See contributing/decisions/testing/package-tests-on-sources.md.

import { afterAll, beforeAll, describe, expect, test } from "bun:test"

import {
  type CheckDeclarationsOptions,
  type Consumer,
  createConsumer,
  pack,
  type PackedPackage,
} from "npm-consumer"

/** Options of the package test. */
export interface PackageConsumerOptions {
  /** Directory with the modules of the consumer: `main.ts` runs queries and prints their results, and `commonjs.cts` loads the CommonJS build. */
  fixtures: string
  /** Additional packages that the consumer needs, such as database drivers, each with the name under which the repository installs it. */
  dependencies: Record<string, string>
  /** Options of the type checks; the test chooses the compilers itself. */
  checkOptions: Omit<CheckDeclarationsOptions, "compiler">
}

/** Defines the tests of the package in the current directory, already built. */
export function testPackageConsumer({
  fixtures,
  dependencies,
  checkOptions,
}: PackageConsumerOptions) {
  let packed: PackedPackage

  beforeAll(async () => {
    packed = await pack()
  }, 60_000)

  afterAll(() => packed?.dispose())

  // Check the pinned TypeScript version and the minimum version stated in the install section of the user documentation.
  describe.each([
    // The minimum supported version of GraphQL.js.
    { graphql: "graphql-16", compilers: ["typescript"] },
    { graphql: "graphql-17", compilers: ["typescript", "typescript-6"] },
  ])("with $graphql", ({ graphql, compilers }) => {
    let consumer: Consumer

    beforeAll(async () => {
      consumer = await createConsumer({
        fixtures,
        package: packed,
        dependencies: { graphql, ...dependencies },
      })
    }, 60_000)

    afterAll(() => consumer?.dispose())

    test.each(compilers)(
      "emits declarations of the consumer and type-checks their use with %s",
      compiler => consumer.checkDeclarations({ ...checkOptions, compiler }),
      60_000,
    )

    test.each(["node", "bun"])(
      "resolves queries on %s",
      async runtime => {
        const { stdout } = await consumer.run(runtime, ["main.ts"])
        expect(JSON.parse(stdout) as unknown).toEqual({
          result: { data: { users: [{ name: "ALICE" }], userPage: { cursor: null } } },
          selections: {
            users: { args: { filter: { name: "Alice" } }, fields: ["name"] },
            nodes: { args: { limit: 3 }, fields: [] },
          },
        })
      },
      60_000,
    )

    test("loads as CommonJS", () => consumer.run("node", ["commonjs.cts"]), 60_000)
  })
}
