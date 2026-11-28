import { definePackageSiteConfig } from "graphql-orm/docs/config"

export default definePackageSiteConfig("objection-graphql-resolver", {
  description: "Resolve GraphQL queries with Objection.js models and relations",
  ormPages: [{ text: "Virtual Attributes", link: "/virtual-attributes" }],
})
