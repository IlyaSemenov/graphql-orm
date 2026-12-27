---
"orchid-graphql": patch
---

Fix SQL injection through filters, which let clients read rows and tables that the resolvers do not expose.
Filters now accept only named filters and columns of the type without a table prefix; use a named filter for `OR` conditions or columns of related tables.
