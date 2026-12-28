---
"objection-graphql-resolver": patch
"orchid-graphql": patch
---

Fix incorrect inference of the GraphQL context as `unknown` in the `modify` and `transform` callbacks of `r.page` with `r.cursor`.
