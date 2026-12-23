// The package test that both public packages share: checks a packed package as a consumer project installs it.
// See contributing/decisions/testing/package-tests-on-sources.md.

import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { cp, mkdir, mkdtemp, realpath, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join, resolve, sep } from "node:path"

const repositoryRoot = join(import.meta.dir, "../../..")

/** Options of the package test. */
export interface PackageConsumerOptions {
  /** Directory of the package, already built. */
  packageRoot: string
  /**
   * Directory with the modules of the consumer.
   * Its `main.ts` prints a JSON value, and its `declaration-consumer/` uses the modules through their emitted declarations in `declarations/`.
   */
  fixtures: string
  /** Packages that the consumer installs besides the dependencies and the peer dependencies of the package, such as a database driver; the package itself cannot import them. */
  install: string[]
  /** The value that `main.ts` prints. */
  output: unknown
}

/**
 * Runs a command in `cwd` and returns its standard output, throwing with its output on failure.
 *
 * `timeout` limits a command that can hang, in milliseconds: `spawnSync` blocks the event loop, so the timeout of the calling test cannot stop it.
 */
function run(cmd: string[], cwd: string, timeout = 60_000): string {
  const result = Bun.spawnSync({ cmd, cwd, timeout })
  if (result.exitCode !== 0) {
    const outcome = result.exitedDueToTimeout ? "timed out" : "failed"
    throw new Error(`${cmd.join(" ")} ${outcome}:\n${result.stdout}${result.stderr}`)
  }
  return result.stdout.toString()
}

/**
 * Type-checks a TypeScript project of the consumer, throwing with the errors.
 *
 * Ignores the errors in the files of the installed dependencies, because the declarations of the ORMs have their own.
 * `skipLibCheck` would also skip the declarations of the package and of the consumer.
 */
function checkTypes(tsc: string[], project: string, cwd: string) {
  const cmd = [...tsc, "-p", project, "--pretty", "false"]
  const result = Bun.spawnSync({ cmd, cwd, timeout: 60_000 })
  if (result.exitCode === 0) {
    return
  }
  const output = `${result.stdout}${result.stderr}`.trimEnd()
  // The next lines of a diagnostic are indented.
  const ownErrors = output.split(/\n(?=\S)/).filter(diagnostic => {
    const file = /^(.+?)\(\d+,\d+\): error TS/.exec(diagnostic)?.[1]
    return !file || !resolve(cwd, file).startsWith(join(repositoryRoot, "node_modules") + sep)
  })
  // Only filter the diagnostics when TypeScript exits with a diagnostic status, unlike after a crash or a timeout.
  const completed = result.exitCode === 1 || result.exitCode === 2
  if (!completed || ownErrors.length) {
    throw new Error(`${cmd.join(" ")} failed:\n${completed ? ownErrors.join("\n") : output}`)
  }
}

/** Defines the tests that type-check and run a consumer of the packed package. */
export function testPackageConsumer(options: PackageConsumerOptions) {
  const { packageRoot, fixtures, install, output } = options
  // Holds the package with its dependencies in `node_modules/`, and the consumer in a subdirectory with a `node_modules/` of its own.
  let testRoot: string
  let consumerRoot: string

  beforeAll(async () => {
    const manifest = (await Bun.file(join(packageRoot, "package.json")).json()) as {
      name: string
      dependencies?: Record<string, string>
      peerDependencies?: Record<string, string>
    }
    // TypeScript reports real paths.
    testRoot = await realpath(await mkdtemp(join(tmpdir(), `${manifest.name}-consumer-`)))
    consumerRoot = join(testRoot, "consumer")
    await cp(fixtures, consumerRoot, { recursive: true })

    // The release publishes with npm; without `--ignore-scripts`, npm runs the scripts of the package.
    const [{ filename }] = JSON.parse(
      run(
        ["npm", "pack", "--json", "--ignore-scripts", "--pack-destination", testRoot],
        packageRoot,
      ),
    ) as [{ filename: string }]
    const target = join(testRoot, "node_modules", manifest.name)
    await mkdir(target, { recursive: true })
    run(["tar", "-xzf", join(testRoot, filename), "-C", target, "--strip-components=1"], testRoot)

    // Links to the installed versions keep the test independent of the network.
    // The package sees only its declared dependencies, so that an import of an undeclared one fails.
    const dependencies = Object.keys({ ...manifest.dependencies, ...manifest.peerDependencies })
    for (const [parent, names] of [
      [testRoot, dependencies],
      [consumerRoot, install],
    ] as const) {
      for (const name of names) {
        const link = join(parent, "node_modules", name)
        await mkdir(dirname(link), { recursive: true })
        await symlink(join(packageRoot, "node_modules", name), link)
      }
    }

    await writeFile(join(consumerRoot, "package.json"), JSON.stringify({ type: "module" }))
    await writeFile(
      join(consumerRoot, "tsconfig.json"),
      JSON.stringify({
        compilerOptions: {
          module: "nodenext",
          target: "esnext",
          strict: true,
          skipLibCheck: false,
          declaration: true,
          emitDeclarationOnly: true,
          rootDir: ".",
          outDir: "declarations",
          // The consumer imports its modules by their file names, as Node.js requires.
          allowImportingTsExtensions: true,
          // The DOM library declares `console` of the fixtures instead of the types of Node.js.
          lib: ["esnext", "dom"],
          types: [],
        },
        include: ["*.ts"],
      }),
    )
    await writeFile(
      join(consumerRoot, "tsconfig.declarations.json"),
      JSON.stringify({
        extends: "./tsconfig.json",
        compilerOptions: { noEmit: true, emitDeclarationOnly: false },
        include: ["declarations/**/*.d.ts", "declaration-consumer/*.ts"],
        // TypeScript excludes `outDir` by default.
        exclude: [],
      }),
    )
  }, 60_000)

  afterAll(async () => {
    await rm(testRoot, { recursive: true, force: true })
  })

  describe.each([
    ["pinned", [join(repositoryRoot, "node_modules/.bin/tsc")]],
    // The minimum version that consumers need, as the install section of the user documentation states.
    ["minimum", ["node", Bun.resolveSync("typescript-6/lib/tsc.js", import.meta.dir)]],
  ])("TypeScript %s", (_, tsc) => {
    test("emits declarations of the consumer and type-checks their use", async () => {
      // Declarations of another version must not pass for the ones of this version.
      await rm(join(consumerRoot, "declarations"), { recursive: true, force: true })
      checkTypes(tsc, "tsconfig.json", consumerRoot)
      checkTypes(tsc, "tsconfig.declarations.json", consumerRoot)
    }, 60_000)
  })

  describe.each(["node", "bun"])("%s", runtime => {
    test("runs the consumer", () => {
      expect(JSON.parse(run([runtime, "main.ts"], consumerRoot)) as unknown).toEqual(output)
    }, 60_000)
  })
}
