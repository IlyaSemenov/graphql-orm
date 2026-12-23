# Package tests on the sources

The tests in `tests/` of a public package, except the package test, import it by its name, and `paths` of its `tests/tsconfig.json` resolve the name to `src/`, along with the names of the private packages that it bundles:

```json
{
  "compilerOptions": {
    "paths": {
      "orchid-graphql": ["../src"],
      "graphql-orm": ["../../base/src"]
    }
  }
}
```

So the tests see only what `src/index.ts` exports and run without a build.
The package test, `tests/package/consumer.package-test.ts`, which the `test:package` script runs after the build, checks the packed package instead, with each version of GraphQL.js that [supported versions](../../conventions/supported-versions.md) list.
The consumer project links the dependencies that the repository has installed, so the package cannot import an undeclared one, and the test fails when their versions do not fit the ranges that the package declares.
The test emits the declarations of the consumer modules and type-checks their use, resolves GraphQL queries on Node.js and Bun, and loads the package as CommonJS.
It repeats the type checks with the minimum TypeScript only for the latest major of GraphQL.js.
publint and attw of the build check `package.json` and the resolution of the declarations.

The alternatives:

- The same tests on the built packages through their real `exports` would also check how the packages resolve.
  But they would need a fresh build before every run, and without one the names resolve to a stale `dist`.
  They would still not emit the declarations of a consumer, so the package test would remain.
