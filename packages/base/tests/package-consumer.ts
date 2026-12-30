// The package test that the public packages share: checks a packed package as a consumer project installs it.
// See contributing/decisions/testing/package-tests-on-sources.md.

import { afterAll, beforeAll, describe, expect, test } from "bun:test"

import { type CheckDeclarationsOptions, type Consumer, createConsumer } from "npm-consumer"

/** Options of the package test. */
export interface PackageConsumerOptions {
  /** Directory with the modules of the consumer: `main.ts` runs queries and prints their results, and `commonjs.cts` loads the package from CommonJS. */
  fixtures: string
  /** Additional packages that the consumer needs, such as database drivers, each with the name under which the repository installs it. */
  dependencies: Record<string, string>
  /** Options of the type checks; the test chooses the compiler itself. */
  checkOptions: Omit<CheckDeclarationsOptions, "compiler">
}

/** Defines the tests of the package in the current directory, already built. */
export function testPackageConsumer({
  fixtures,
  dependencies,
  checkOptions,
}: PackageConsumerOptions) {
  describe("with the current versions", () => {
    let consumer: Consumer

    beforeAll(async () => {
      consumer = await createConsumer({
        fixtures,
        dependencies: { graphql: "graphql-17", ...dependencies },
      })
    }, 60_000)

    afterAll(() => consumer?.dispose())

    test(
      "emits declarations of the consumer and type-checks their use",
      () => consumer.checkDeclarations(checkOptions),
      60_000,
    )

    test.each(["node", "bun"])(
      "resolves queries on %s",
      runtime => expectResolvedQueries(consumer, runtime),
      60_000,
    )

    test("loads from CommonJS", () => consumer.run("node", ["commonjs.cts"]), 60_000)
  })

  test("type-checks and resolves queries with the minimum TypeScript and GraphQL.js", async () => {
    await using consumer = await createConsumer({
      fixtures,
      dependencies: { graphql: "graphql-16", ...dependencies },
    })
    // Emits too: the types of resolvers are inferred, and compilers can emit such types differently.
    await consumer.checkDeclarations({ ...checkOptions, compiler: "typescript-6" })
    await expectResolvedQueries(consumer, "node")
  }, 60_000)
}

/** Runs `main.ts` of the consumer and checks the results that it prints. */
async function expectResolvedQueries(consumer: Consumer, runtime: string) {
  const { stdout } = await consumer.run(runtime, ["main.ts"])
  expect(JSON.parse(stdout) as unknown).toEqual({
    result: {
      data: { users: [{ name: "ALICE", loud_name: "ALICE!" }], userPage: { cursor: null } },
    },
    selections: {
      users: { args: { filter: { name: "Alice" } }, fields: ["name", "loud_name"] },
      nodes: { args: { limit: 3 }, fields: [] },
    },
  })
}
