# Decisions

## Resolving

- [Distinct values of repeated fields through the default resolver of GraphQL.js](decisions/resolving/values-of-repeated-fields.md), rather than through a change of the schema.
- [An error for a page size above an optional maximum](decisions/resolving/page-size-limit.md), rather than a reduced page or a limit by default.
- [Types of field resolvers from the type that `fields` expects](decisions/resolving/field-resolver-types.md) in `@kern-orm/graphql`, rather than from typed builders that a callback receives.
- [One call that binds the type of the context](decisions/resolving/context-binding.md) for both the tables and the graph, rather than a curried `r.table`.
- [Opt-in filtering by GraphQL field names](decisions/resolving/filter-keys.md), rather than a restriction by default or by the names of the columns.

## Testing

- [Package tests on the sources](decisions/testing/package-tests-on-sources.md): the tests resolve the package names to `src/`, and a package test of its own checks each packed package as a consumer installs it, rather than every test on the built packages.
