# Backlog

Work not done yet, one file per item, in buckets by importance.
Within a bucket, items run roughly from the most important; the order is a loose hint, not a plan.

## Next

- [Orchid field transform through relations](orchid-field-transform-through-relations.md): `r.field({ transform })` is skipped when the type is loaded through a relation, which leaks values the transform masks.
- [Objection relation pages under lists](objection-relation-pages-under-lists.md): a paginated relation gives every parent of a list the same page.

## Later

- [Filters on pages](filters-on-pages.md): the `filter` argument of a paginated field is ignored.
- [Aliased fields](aliased-fields.md): a client alias of a page's `nodes` or of a field resolved with `path` breaks resolution.
- [Page without nodes](page-without-nodes.md): a page selected with only `cursor` fails.
- [Relation transform](relation-transform.md): the `transform` callback of `r.relation` is never called.
- [Orchid camel-case operators](orchid-camel-case-operators.md): filter operators whose Orchid ORM name has an inner capital letter, such as `startsWith`, fail in orchid-graphql.
- [Zero page size](zero-page-size.md): `take: 0` fails in Objection on a non-empty result.
- [Orchid deep relation chains](orchid-deep-relation-chains.md): Orchid ORM fails on deep chains of the same relations.
- [Maximum page size](maximum-page-size.md): a server-side limit of the client's `take`.
- [Filter keys of hidden fields](filter-keys-of-hidden-fields.md): filters can reference columns that `fields` hides.
- [Table transform tests](table-transform-tests.md): the table resolver's `transform` option is untested and undocumented.

## Keeping the backlog

- Give each item a file of its own: for a bug, the reproducing query and the expected result; for other work, its preliminary decisions and open questions.
  List it in this index under the bucket of its importance with a short summary.
- Add a new item where its importance roughly fits, without reordering other items to place it exactly.
- When the user documentation of a bug shows a "Currently broken" warning or a workaround, name those pages in its item.
- Once an item is fixed, update every warning and workaround it has on the pages of both sites; if only one package is fixed, keep the remaining scope in the item and the documentation.
  Delete the item, its file and its line in this index, once it is done or decided against.
