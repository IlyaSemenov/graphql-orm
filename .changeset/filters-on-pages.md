---
"objection-graphql-resolver": patch
"orchid-graphql": patch
---

Fix the `filter` argument of paginated fields being ignored where filters are enabled.
A relation page follows the `filters` option of its own `r.page`, not that of the query or relation that loads its parent.
