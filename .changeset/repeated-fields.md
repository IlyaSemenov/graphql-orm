---
"objection-graphql-resolver": patch
"orchid-graphql": patch
"@kern-orm/graphql": patch
---

Fix wrong results or errors when a query selects one relation, page, or field with `transform` under several aliases with different arguments.
If you have your own GraphQL resolver for such a relation or page, read the value with `defaultFieldResolver(parent, args, context, info)` from `graphql` instead of `parent.posts`.
