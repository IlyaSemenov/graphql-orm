---
"orchid-graphql": patch
---

Fix pages with `take` below 1 returning one row: such a page size is now rejected with "take must be a positive integer."
