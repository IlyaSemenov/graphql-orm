---
"objection-graphql-resolver": patch
"orchid-graphql": patch
---

Include `undefined` in the TypeScript result of `graph.resolve` when its options allow a `path`, since the client can omit the field at that path.
