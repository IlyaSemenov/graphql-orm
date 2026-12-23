# Package tests on the sources

The tests in `tests/` of a public package import it by its name, and `paths` of its `tests/tsconfig.json` resolve the name to `src/`, along with the names of the private packages that it bundles:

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
The test workflow checks the built packages instead: it installs both into a consumer project, `.github/graphql-consumer/`, loads them as ESM and CommonJS, and runs and type-checks the tests of GraphQL selections and resolvers there with several versions of GraphQL.js.
publint and attw of the build check `package.json` and the resolution of the declarations.

The alternatives:

- All tests of `tests/` on the built packages through their real `exports` would check the consumer view without a consumer project.
  But they would need a fresh build before every run, and without one the names resolve to a stale `dist`.
