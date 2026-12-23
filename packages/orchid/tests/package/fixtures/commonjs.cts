// Loads the CommonJS build of the package.

declare function require(name: "orchid-graphql"): typeof import("orchid-graphql")

const r = require("orchid-graphql")

r.graph({})
