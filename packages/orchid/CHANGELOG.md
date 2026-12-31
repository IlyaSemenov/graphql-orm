# orchid-graphql

## 2.3.0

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
- f2d062c: Fix pages with `take` below 1 returning one row: such a page size is now rejected with "take must be a positive integer."
- 84a24ea: Fix wrong results or errors when a query selects one relation, page, or field with `transform` under several aliases with different arguments.
  If you have your own GraphQL resolver for such a relation or page, read the value with `defaultFieldResolver(parent, args, context, info)` from `graphql` instead of `parent.posts`.

## 2.2.2

### Patch Changes

- 8b9b271: Fix ignored filters and failing fields with names like `constructor` inherited from `Object.prototype`.
- 8d2edba: Fix unknown operator errors for filters such as `id__notIn` and `name__startsWith`.
- f907012: Fix incorrect inference of the GraphQL context as `unknown` in the `modify` and `transform` callbacks of `r.page` with `r.cursor`.

## 2.2.1

### Patch Changes

- 75eb3d5: Fix aliases of page `nodes` and of fields resolved with `path`.
  Fix repeated selections of a field or relation under different aliases with the same arguments.
- 50acd32: Fix the TypeScript error TS4023 in projects that emit declarations of modules exporting resolvers, paginators, or graphs.
- 82922c2: Fix the `filter` argument of paginated fields being ignored where filters are enabled.
  A relation page follows the `filters` option of its own `r.page`, not that of the query or relation that loads its parent.
- 05e214b: Correct the declared Node.js support to `^14.18.0 || >=16.0.0`: on earlier versions, `require()` of the package fails.
- da04fc3: Fix SQL injection through filters, which let clients read rows and tables that the resolvers do not expose.
  Filters now accept only named filters and columns of the type without a table prefix; use a named filter for `OR` conditions or columns of related tables.
- 40e2f11: Fix `r.field` transforms receiving a list of rows instead of the page of a sibling `r.page` field.
- 40e2f11: Fix `transform` of `r.field` and `r.table` being skipped for types loaded through a relation, which returned values that the transform masks.
  An `afterQuery` hook that a custom field resolver adds to a root query receives the values before these transforms; to process the transformed values, use `query.transform`.
- 44c9f1b: Fix the `transform` option of `r.relation` and `r.page` being ignored.

## 2.2.0

### Minor Changes

- f1618e7: Support GraphQL.js 17 alongside GraphQL.js 16.

## 2.1.0

### Minor Changes

- 474cd71: Suggest and check column, relation, and modifier names in string field mappings passed to `r.table`.

### Patch Changes

- 689e38e: Fix pagination when a query requests the cursor without selecting nodes.
- 64afbeb: Reject scalar queries such as `count()` and `get()` in TypeScript when `graph.resolve` has no expected result type.
- 689e38e: Include `undefined` in the TypeScript result of `graph.resolve` when its options allow a `path`, since the client can omit the field at that path.
- c23edad: Infer the GraphQL context type from `r.graph<Context>` in model and table `transform` callbacks.

## 2.0.0

### Major Changes

- d76878d: Cursor pagination now follows the complete query ordering correctly, including nullable fields, explicit null placement, mixed directions, and UUID, date, timestamp, and numeric cursor values.
  This release requires Orchid ORM 1.51 or newer; as a result, `contains` filters accept plain substring values without SQL wildcard syntax.

## 1.9.1

### Patch Changes

- 312b2f7: Allow null and undefined as filter value.

## 1.9.0

### Minor Changes

- e94f2f6: Export `filterQuery` function.

## 1.8.1

### Patch Changes

- 555419a: Add proper `exports` section to `package.json`. Allow native ESM import of this module.

## 1.8.0

### Minor Changes

- 0ca55fb: Refactor cursor pagination:

  - Expect explicit list of fields to sort on.
  - If not provided, take the list of sort fields from the query itself.
  - Fix crash on naming clash when e.g. paginating over `id` with subquery also having `id`.

### Patch Changes

- 8d7c54c: Run subquery modify prior to applying pagination.

## 1.7.0

### Minor Changes

- 85f1e5b: Basic type check for `graph.resolve()` query argument. Use latest orchid-orm types.

## 1.6.0

### Minor Changes

- d527653: Type graph resolve result as `Promise<T>` instead of `Query`.
- d527653: Return `Promise<undefined>` instead of `undefined` for non-requested fields.

## 1.5.2

### Patch Changes

- 91c309d: Remove dependency on `pqb`.

## 1.5.1

### Patch Changes

- 05d7316: Revert inlining graphql-parse-resolve-info, bump its version instead.

## 1.5.0

### Minor Changes

- 262aa3e: Inline graphql-parse-resolve-info to prevent false peer dependency error in dependent packages.

## 1.4.5

### Patch Changes

- 4b34b55: Compatibility with latest Orchid (1.23).

## 1.4.4

### Patch Changes

- 0e6c235: Update to work with pqb 0.21

## 1.4.3

### Patch Changes

- 4a74f52: Allow pqb 0.18

## 1.4.2

### Patch Changes

- 93c3113: Allow pqb 0.17, fix devDependencies.

## 1.4.1

### Patch Changes

- 2aa2a48: Fix root subfield lookup when the field was not requested by the client.

## 1.4.0

### Minor Changes

- 49ea582: Support resolving non-root GraphQL fields (#27).

### Patch Changes

- b10f1d2: Make GraphResolveOptions a <Context> generic.

## 1.3.1

### Patch Changes

- 0dc6aa8: Allow pqb 0.16 in peer deps.

## 1.3.0

### Minor Changes

- 0dc1798: Use pqb 0.14 with new raw SQL and afterQuery hook.

## 1.2.0

### Minor Changes

- f90441e: Update orchid-orm, pqb and use the new Orchid `transform` method for pagination in `orchid-graphql`.

## 1.1.1

### Patch Changes

- 19c8c39: Allow pqb 0.12 in peer deps.

## 1.1.0

### Minor Changes

- 030b302: Define graph resolver context type and pass it to callbacks.

## 1.0.0

### Major Changes

- 463ebee: Merge objection-graphql-resolver and orchid-orm, extract common core to graphql-orm.
