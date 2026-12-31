# objection-graphql-resolver

## 7.9.0

### Minor Changes

- b4dd71d: Add the `restrictFilters` option of types and graphs, which limits the keys of client filters.
  When a type lists `fields` and does not allow all fields, its restricted filters accept only named filters and the GraphQL names of the fields that return a column unchanged.
  The `extraFilterColumns` option of a type allows other columns, and the `fields` option of `filterQuery` limits the keys that it accepts.
- f2d062c: Add the `maxTake` option of `r.cursor`, which limits the page size that clients can request with the `take` argument.
- 564c717: Add `r.withContext<Context>()` to type the GraphQL context once for a graph whose types are defined in several modules.

### Patch Changes

- 5649421: Fix TypeScript 7 accepting in a graph the resolvers of types that require a context the graph does not provide.
  Fix TypeScript 6 sometimes rejecting calls of separately declared `r.field`, `r.relation`, and `r.page` resolvers from callbacks with a typed context.
  For resolvers that need different contexts, pass a type that satisfies all of them, as in `r.graph<A & B>`.
- f2d062c: Fix an unclear error for pages of non-empty lists with `take` below 1: such a page size is now rejected with "take must be a positive integer."
- 84a24ea: Fix wrong results or errors when a query selects one relation, page, or field with `transform` under several aliases with different arguments.
  If you have your own GraphQL resolver for such a relation or page, read the value with `defaultFieldResolver(parent, args, context, info)` from `graphql` instead of `parent.posts`.

## 7.8.2

### Patch Changes

- 8b9b271: Fix ignored filters and failing fields with names like `constructor` inherited from `Object.prototype`.
- f907012: Fix incorrect inference of the GraphQL context as `unknown` in the `modify` and `transform` callbacks of `r.page` with `r.cursor`.

## 7.8.1

### Patch Changes

- 75eb3d5: Fix aliases of page `nodes` and of fields resolved with `path`.
  Fix repeated selections of a field or relation under different aliases with the same arguments.
- 50acd32: Fix the TypeScript error TS4023 in projects that emit declarations of modules exporting resolvers, paginators, or graphs.
- 82922c2: Fix the `filter` argument of paginated fields being ignored where filters are enabled.
  A relation page follows the `filters` option of its own `r.page`, not that of the query or relation that loads its parent.
- 05e214b: Correct the declared Node.js support to `^14.18.0 || >=16.0.0`: on earlier versions, `require()` of the package fails.
- f0629d1: Fix SQL queries running twice when a resolver returns the result of `graph.resolve` or `graph.resolvePage` without `await` under Apollo Server.
- 44c9f1b: Fix the `transform` option of `r.relation` and `r.page` being ignored.
- a86acaf: Fix `r.field` transforms missing a sibling `r.page` result when the client selects the page after the transformed field.

## 7.8.0

### Minor Changes

- f1618e7: Support GraphQL.js 17 alongside GraphQL.js 16.

## 7.7.1

### Patch Changes

- 689e38e: Fix pagination when a query requests the cursor without selecting nodes.
- 689e38e: Include `undefined` in the TypeScript result of `graph.resolve` when its options allow a `path`, since the client can omit the field at that path.
- c23edad: Infer the GraphQL context type from `r.graph<Context>` in model and table `transform` callbacks.

## 7.7.0

### Minor Changes

- 143d24e: Support Objection.js 4.

## 7.6.2

### Patch Changes

- 2533d89: Fix an error when resolving a model without an ID column and none of its columns are requested.

## 7.6.1

### Patch Changes

- 312b2f7: Allow null and undefined as filter value.

## 7.6.0

### Minor Changes

- e94f2f6: Export `filterQuery` function.

## 7.5.1

### Patch Changes

- 555419a: Add proper `exports` section to `package.json`. Allow native ESM import of this module.

## 7.5.0

### Minor Changes

- 0ca55fb: Refactor cursor pagination:

  - Expect explicit list of fields to sort on.
  - If not provided, take the list of sort fields from the query itself.
  - Fix crash on naming clash when e.g. paginating over `id` with subquery also having `id`.

### Patch Changes

- 8d7c54c: Run subquery modify prior to applying pagination.

## 7.4.0

### Minor Changes

- f3f5f31: Type graph resolve result as `Promise<T>` instead of `Query`.

### Patch Changes

- e802bea: Return `Promise<undefined>` instead of `undefined` for non-requested fields.

## 7.3.1

### Patch Changes

- 05d7316: Revert inlining graphql-parse-resolve-info, bump its version instead.

## 7.3.0

### Minor Changes

- 262aa3e: Inline graphql-parse-resolve-info to prevent false peer dependency error in dependent packages.

## 7.2.2

### Patch Changes

- 2f28c2b: Support `modelField` in addition to `tableField` as per docs (fix #33).

## 7.2.1

### Patch Changes

- 2aa2a48: Fix root subfield lookup when the field was not requested by the client.

## 7.2.0

### Minor Changes

- 49ea582: Support resolving non-root GraphQL fields (#27).

### Patch Changes

- b10f1d2: Make GraphResolveOptions a <Context> generic.

## 7.1.0

### Minor Changes

- 030b302: Define graph resolver context type and pass it to callbacks.

## 7.0.0

### Major Changes

- 463ebee: Merge objection-graphql-resolver and orchid-orm, extract common core to graphql-orm.
