---
"orchid-graphql": patch
---

Fix `transform` of `r.field` and `r.table` being skipped for types loaded through a relation, which returned values that the transform masks.
An `afterQuery` hook that a custom field resolver adds to a root query receives the values before these transforms; to process the transformed values, use `query.transform`.
