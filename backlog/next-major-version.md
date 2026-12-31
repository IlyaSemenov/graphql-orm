# Next major version

Breaking changes to `objection-graphql-resolver` and `orchid-graphql`, with the matching changes to `@kern-orm/graphql`, collected to release together.

Decided:

- Restrict filters by default: `restrictFilters` becomes `true`, and `restrictFilters: false` restores filters by every column.
  Update [the decision](../contributing/decisions/resolving/filter-keys.md) and the guides on filters and access control, and describe in the changeset how to keep the filters of existing clients with `extraFilterColumns`.
- Export each function under one name: keep `createGraphResolver`, `defineTableResolver`, `defineModelResolver`, `defineFieldResolver`, `defineRelationResolver`, `definePageResolver`, and `defineCursorPaginator`, and remove their short aliases, such as `r.graph` and `r.table`.
  Rewrite the guides, READMEs, and playgrounds, which use the aliases, and list the replacements in the changeset.

Open:

- Whether `filterQuery` should require its `fields` option, or an explicit permission to filter by every column, since its default reveals hidden columns when the filter comes from a client.
- Whether the page size should have a limit by default; [the decision](../contributing/decisions/resolving/page-size-limit.md) weighs the alternatives.
- How to parse a filter key with several `__`.
  `id__gt__junk` filters as `id__gt`, and a GraphQL field such as `post__title` cannot be a key, because the first `__` starts the operator (`packages/base/src/filter/filter.ts`).
- How to reject in `graph.resolvePage` a paginator that needs more of the context than the graph has.
  Declaring `paginate` of `Paginator` and `RootPaginator` as a property with a function type does it, but also rejects a paginator whose query parameter has the type of a specific table; [the decision](../contributing/decisions/resolving/context-binding.md#the-context-that-resolvers-require) has the details.
- Whether to remove `modelField`, the undocumented alias of `tableField` in `r.field`, `r.relation`, and `r.page` (`packages/base/src/resolvers/field.ts`).
- Whether to drop old supported versions, such as Node.js 14 and 16 and Objection.js 2.
