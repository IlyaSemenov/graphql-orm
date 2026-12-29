// Loads the package from CommonJS, which can require its ES modules in the supported versions of Node.js.

declare function require(name: "@kern-orm/graphql"): typeof import("@kern-orm/graphql")

const r = require("@kern-orm/graphql")

r.graph({})
