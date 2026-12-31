---
"objection-graphql-resolver": patch
"orchid-graphql": patch
"@kern-orm/graphql": patch
---

Fix TypeScript 7 accepting in a graph the resolvers of types that require a context the graph does not provide.
Fix TypeScript 6 sometimes rejecting calls of separately declared `r.field`, `r.relation`, and `r.page` resolvers from callbacks with a typed context.
For resolvers that need different contexts, pass a type that satisfies all of them, as in `r.graph<A & B>`.
