---
"objection-graphql-resolver": patch
---

Fix an unclear error for pages of non-empty lists with `take` below 1: such a page size is now rejected with "take must be a positive integer."
