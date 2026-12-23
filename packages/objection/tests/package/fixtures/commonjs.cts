// Loads the CommonJS build of the package.

declare function require(
  name: "objection-graphql-resolver",
): typeof import("objection-graphql-resolver")

const r = require("objection-graphql-resolver")

r.graph({})
