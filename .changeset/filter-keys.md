---
"objection-graphql-resolver": minor
"orchid-graphql": minor
"@kern-orm/graphql": minor
---

Add the `restrictFilters` option of types and graphs, which limits the keys of client filters.
When a type lists `fields` and does not allow all fields, its restricted filters accept only named filters and the GraphQL names of the fields that return a column unchanged.
The `extraFilterColumns` option of a type allows other columns, and the `fields` option of `filterQuery` limits the keys that it accepts.
