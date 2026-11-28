---
"orchid-graphql": patch
---

Reject scalar queries such as `count()` and `get()` in TypeScript when `graph.resolve` has no expected result type.
