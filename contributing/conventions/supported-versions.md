# Supported versions

- State the minimum TypeScript version for consumers in the install section of the user documentation, and keep it in `devDependencies` of the root `package.json` as `typescript-6`, renamed after its major version.
- Declare the minimum version of Node.js in `engines` of each public package.
- Use only the APIs of the minimum Node.js version of `engines`, or check that the runtime has a newer one before calling it: tsdown builds for that version and lowers newer syntax but not newer APIs.
- Do not test the minimum version of Node.js: CI runs the versions of `mise.toml`.
- Keep the minimum version of GraphQL.js and its latest major in `devDependencies` of the root `package.json`, such as `graphql-16` and `graphql-17`.
  Update them and the test when changing the supported majors in `peerDependencies`.
  The package test checks one consumer with the latest major and the pinned TypeScript, and another one with the minimum versions of both.
- When changing the supported majors of Objection.js in `peerDependencies`, update the versions that `.github/workflows/test.yml` tests.
