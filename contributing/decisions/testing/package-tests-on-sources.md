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
The package test, `tests/package/consumer.package-test.ts`, which the `test:package` script runs after the build, checks the packed package instead: a consumer project that installs it emits the declarations of its modules, type-checks their use with the pinned and the minimum TypeScript, and resolves a GraphQL query on Node.js and Bun.
The test workflow also installs both packages into a consumer project, `.github/graphql-consumer/`, loads them as ESM and CommonJS, and runs and type-checks the tests of GraphQL selections and resolvers there with several versions of GraphQL.js.
publint and attw of the build check `package.json` and the resolution of the declarations.

The alternatives:

- The same tests on the built packages through their real `exports` would also check how the packages resolve.
  But they would need a fresh build before every run, and without one the names resolve to a stale `dist`.
  They would still not emit the declarations of a consumer, so the package test would remain.
