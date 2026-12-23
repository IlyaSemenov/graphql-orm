# Backlog

## Next

- [Orchid field transform through relations](backlog/orchid-field-transform-through-relations.md): `r.field({ transform })` is skipped when the type is loaded through a relation, which leaks values the transform masks.
- [Objection relation pages under lists](backlog/objection-relation-pages-under-lists.md): a paginated relation gives every parent of a list the same page.

## Later

- [Package for kern-orm](backlog/kern-orm-package.md): a third public package, after kern-orm reaches 1.0.
- [Filters on pages](backlog/filters-on-pages.md): the `filter` argument of a paginated field is ignored.
- [Aliased fields](backlog/aliased-fields.md): a client alias of a page's `nodes` or of a field resolved with `path` breaks resolution.
- [Relation transform](backlog/relation-transform.md): the `transform` callback of `r.relation` is never called.
- [Orchid camel-case operators](backlog/orchid-camel-case-operators.md): filter operators whose Orchid ORM name has an inner capital letter, such as `startsWith`, fail in orchid-graphql.
- [Zero page size](backlog/zero-page-size.md): `take: 0` fails in Objection on a non-empty result.
- [Orchid deep relation chains](backlog/orchid-deep-relation-chains.md): Orchid ORM fails on deep chains of the same relations.
- [Maximum page size](backlog/maximum-page-size.md): a server-side limit of the client's `take`.
- [Filter keys of hidden fields](backlog/filter-keys-of-hidden-fields.md): filters can reference columns that `fields` hides.
- [Table transform tests](backlog/table-transform-tests.md): the table resolver's `transform` option is untested and undocumented.
