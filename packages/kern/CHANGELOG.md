# @kern-orm/graphql

## 0.2.0

### Minor Changes

- b4dd71d: Add the `restrictFilters` option of types and graphs, which limits the keys of client filters.
  When a type lists `fields` and does not allow all fields, its restricted filters accept only named filters and the GraphQL names of the fields that return a column unchanged.
  The `extraFilterColumns` option of a type allows other columns, and the `fields` option of `filterQuery` limits the keys that it accepts.
- 76e21de: Type the callbacks of `r.field`, `r.relation`, and `r.page` inside `fields` of `r.table(db.post, …)`: `modify` receives a query with the columns and relations of the table or of the related table, `transform` of `r.field` receives the type of the selected value when it comes after `modify`, and `tableField` accepts only columns in `r.field` and only relations in `r.relation` and `r.page`.
  With an explicit context, as in `r.table<Context>(db.post, …)`, the callbacks keep the general types; pass the context to `r.graph<Context>` instead.
  Check or cast the type of an argument of `tree.args` before you pass it to a condition.
  Replace `modelField` in the options of these functions with `tableField`.
  Replace explicit type arguments, such as in `r.field<KernOrmTypes, Context>`, with `r.field<AnySelectQuery, Context>`, where `AnySelectQuery` is a type of `kern-orm`, or remove them inside `fields` of a table in `r.graph<Context>`.
  It requires kern-orm 1.3.0 or later.
- f2d062c: Add the `maxTake` option of `r.cursor`, which limits the page size that clients can request with the `take` argument.
- 564c717: Add `r.withContext<Context>()` to type the GraphQL context once for a graph whose types are defined in several modules.

### Patch Changes

- 5649421: Fix TypeScript 7 accepting in a graph the resolvers of types that require a context the graph does not provide.
  Fix TypeScript 6 sometimes rejecting calls of separately declared `r.field`, `r.relation`, and `r.page` resolvers from callbacks with a typed context.
  For resolvers that need different contexts, pass a type that satisfies all of them, as in `r.graph<A & B>`.
- 84a24ea: Fix wrong results or errors when a query selects one relation, page, or field with `transform` under several aliases with different arguments.
  If you have your own GraphQL resolver for such a relation or page, read the value with `defaultFieldResolver(parent, args, context, info)` from `graphql` instead of `parent.posts`.

## 0.1.0

### Minor Changes

- 7e06571: Resolve GraphQL queries with kern-orm: each root field with its nested relations, cursor pages, and filters in one SQL statement.
