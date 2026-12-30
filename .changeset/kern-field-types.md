---
"@kern-orm/graphql": minor
---

Type the callbacks of `r.field`, `r.relation`, and `r.page` inside `fields` of `r.table(db.post, …)`: `modify` receives a query with the columns and relations of the table or of the related table, `transform` of `r.field` receives the type of the selected value when it comes after `modify`, and `tableField` accepts only columns in `r.field` and only relations in `r.relation` and `r.page`.
With an explicit context, as in `r.table<Context>(db.post, …)`, the callbacks keep the general types; pass the context to `r.graph<Context>` instead.
Check or cast the type of an argument of `tree.args` before you pass it to a condition.
Replace `modelField` in the options of these functions with `tableField`.
Replace explicit type arguments, such as in `r.field<KernOrmTypes, Context>`, with `r.field<AnySelectQuery, Context>`, where `AnySelectQuery` is a type of `kern-orm`, or remove them inside `fields` of a table in `r.graph<Context>`.
It requires kern-orm 1.3.0 or later.
