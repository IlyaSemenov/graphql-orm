# Supported versions

- State the minimum TypeScript version for consumers in the install section of the user documentation, and keep it in `devDependencies` of the root `package.json` as `typescript-6`, renamed after its major version: the package test type-checks its consumer with it and with the pinned `typescript`.
- Declare the minimum version of Node.js in `engines` of each public package.
- Use only the APIs of the minimum Node.js version of `engines`, or check that the runtime has a newer one before calling it: tsdown builds for that version and lowers newer syntax but not newer APIs.
- Do not test the minimum version of Node.js: CI runs the versions of `mise.toml`.
- When changing the supported majors of GraphQL.js or Objection.js in `peerDependencies`, update the versions that `.github/workflows/test.yml` tests.
