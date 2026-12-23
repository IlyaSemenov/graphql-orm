# Testing

## Placing tests

- Test behavior through the public ORM packages: their `tests/` import the package by name and run GraphQL queries against a database.
  The test configuration resolves the name to `src/`; [a decision](../decisions/testing/package-tests-on-sources.md) weighs the alternatives.
- Cover a change to `packages/base` in the tests of both ORM packages, under the same test file name where the feature exists in both.
- Put a test that reproduces a reported issue in `tests/regressions/issue-<number>-<summary>.test.ts`.
- Add a scenario to the package test only if it can pass on the sources and fail because of how the package is built, published, installed, resolved, or imported; npm-consumer's [guide to choosing what to test](https://github.com/IlyaSemenov/npm-consumer#choosing-what-to-test) lists such scenarios.
- Export a value of every new kind that users create with a package, such as a new resolver, from `tests/package/fixtures/resolvers.ts` of the package, so that the package test emits its declaration.
- Give each kind of test a file suffix that tells which script runs it:
  - `*.test.ts`: runtime tests, which the `test` script runs.
  - `*.type-test.ts`: compile-only type tests, which only the `types` script checks.
  - `*.package-test.ts`: the package test, which the `test:package` script runs after the build.

## Writing tests

- Keep tests deterministic so a failure repeats on every run.
  Generate random inputs from an explicit seed and print the seed in failure messages so the failing input can be replayed.
- Order the tests of a file and of each `describe` block as the chapters of a description of the contract: the main case first, then its variations, errors, and edge cases.
  Add a new test at its place in this order rather than at the end of its file or block.
- Add a `describe` block where the file gives a reason for it: several APIs or behaviors in one file, or a fixture that belongs to some cases but not all.
  Name such a block after what it covers and keep its fixtures inside it.
- Distinguish several same-kind values by role rather than by order.
  When values differ only by order, number them with digits instead of ordinal words.
